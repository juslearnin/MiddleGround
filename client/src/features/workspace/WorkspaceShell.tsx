"use client";

import type {
  FairnessStrategy,
  RoomSnapshot,
  SocketErrorPayload,
} from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  Bell,
  Check,
  Compass,
  Copy,
  Loader2,
  LogOut,
  Map as MapIcon,
  MessageSquareText,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { useToast } from "@/components/ToastProvider";
import { RoomAccessModal, type RoomModalMode } from "@/features/rooms/RoomAccessModal";
import { CompromiseMeter } from "@/features/workspace/CompromiseMeter";
import { MediatorPanel } from "@/features/workspace/MediatorPanel";
import { VenueCard } from "@/features/workspace/VenueCard";
import { VenueDetailsModal } from "@/features/workspace/VenueDetailsModal";
import { VetoConfirmDialog } from "@/features/workspace/VetoConfirmDialog";
import { useRoomSocket } from "@/hooks/useRoomSocket";
import { api, ApiClientError } from "@/lib/api";
import {
  BENGALURU_DEMO_PARTICIPANTS,
  BENGALURU_DEMO_TRAVEL_TIMES,
  BENGALURU_DEMO_VENUES,
  buildDemoRoomSnapshot,
  type ActivityEntry,
} from "@/lib/demoData";
import { parseRawConstraintLocally } from "@/lib/parseConstraintHelper";
import {
  clearClientSession,
  loadClientSession,
  type StoredClientSession,
} from "@/lib/sessionStorage";

const InteractiveMap = dynamic(() => import("@/features/workspace/InteractiveMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[340px] w-full items-center justify-center rounded-2xl border border-slate-800/80 bg-[#070b15]">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
        Loading interactive map...
      </div>
    </div>
  ),
});

type NavTab = "meetup" | "participants" | "venues" | "mediator" | "activity";

const SIDEBAR_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: "meetup", label: "Meetup", icon: Compass },
  { id: "participants", label: "Participants", icon: Users },
  { id: "venues", label: "Venues", icon: MapIcon },
  { id: "mediator", label: "Mediator", icon: Sparkles },
  { id: "activity", label: "Activity", icon: Activity },
];

export function WorkspaceShell() {
  const router = useRouter();
  const { notify } = useToast();
  const searchParams = useSearchParams();
  const requestedDemo = searchParams.get("demo") === "true";
  const requestedRoomId = searchParams.get("room");
  const requestedInvite = searchParams.get("invite");

  const [session, setSession] = useState<StoredClientSession | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>("meetup");
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null);
  const [detailsVenueId, setDetailsVenueId] = useState<string | null>(null);
  const [vetoTargetId, setVetoTargetId] = useState<string | null>(null);
  const [vetoSubmitting, setVetoSubmitting] = useState(false);
  const [vetoError, setVetoError] = useState<string | null>(null);
  const [lastVetoMessage, setLastVetoMessage] = useState<string | null>(null);

  const [discovering, setDiscovering] = useState(false);
  const [reranking, setReranking] = useState(false);
  const [strategy, setStrategy] = useState<FairnessStrategy>("weighted_normalized");

  const [prefInput, setPrefInput] = useState("");
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefFeedback, setPrefFeedback] = useState<string | null>(null);

  const [roomModalMode, setRoomModalMode] = useState<RoomModalMode>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);

  const pushActivity = useCallback(
    (entry: Omit<ActivityEntry, "id" | "timestamp">) => {
      setActivity((prev) => [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
        },
        ...prev,
      ].slice(0, 40));
    },
    []
  );

  // Load Bengaluru Demo via real POST /api/fairness/solve
  const loadBengaluruDemo = useCallback(
    async (vetoedIds: string[] = [], nextStrategy: FairnessStrategy = strategy) => {
      setLoading(true);
      setGlobalError(null);
      setIsDemoMode(true);
      try {
        const solution = await api.solveFairness({
          participants: BENGALURU_DEMO_PARTICIPANTS,
          venues: BENGALURU_DEMO_VENUES,
          travelTimes: BENGALURU_DEMO_TRAVEL_TIMES,
          vetoedIds,
          strategy: nextStrategy,
        });
        const snapshot = buildDemoRoomSnapshot(solution, vetoedIds);
        setRoom(snapshot);
        setSelectedVenueId((prev) =>
          prev && snapshot.rankedVenues.some((v) => v.venue.id === prev)
            ? prev
            : snapshot.rankedVenues[0]?.venue.id ?? null
        );
        pushActivity({
          kind: "system",
          source: "server",
          message: `Ranked ${snapshot.rankedVenues.length} synthetic Bengaluru demo venues using "${nextStrategy}".`,
        });
      } catch (err) {
        setGlobalError(
          err instanceof ApiClientError
            ? err.message
            : "Backend API is unreachable. Start the server on port 4000 to run the fairness solver."
        );
      } finally {
        setLoading(false);
      }
    },
    [pushActivity, strategy]
  );

  // Initial bootstrap: live session vs invite modal vs demo mode
  useEffect(() => {
    const stored = loadClientSession();

    if (requestedInvite) {
      setRoomModalMode("join");
    }

    if (!requestedDemo && stored && (!requestedRoomId || stored.roomId === requestedRoomId)) {
      setSession(stored);
      setIsDemoMode(false);
      setLoading(true);
      setGlobalError(null);

      api
        .getRoom(stored.roomId, stored.sessionToken)
        .then((snapshot) => {
          setRoom(snapshot);
          setSelectedVenueId(snapshot.rankedVenues[0]?.venue.id ?? null);
          const me = snapshot.participants.find((p) => p.id === stored.participantId);
          if (me) setPrefInput(me.rawConstraint);
          pushActivity({
            kind: "system",
            source: "server",
            message: `Loaded room ${snapshot.id} (v${snapshot.version}).`,
          });
        })
        .catch((err) => {
          if (
            err instanceof ApiClientError &&
            (err.status === 401 || err.status === 403 || err.status === 404)
          ) {
            clearClientSession();
            setSession(null);
            setSessionNotice("Your previous guest session expired or was revoked.");
            void loadBengaluruDemo();
          } else {
            setGlobalError(err instanceof Error ? err.message : "Failed to load room.");
          }
        })
        .finally(() => setLoading(false));
      return;
    }

    void loadBengaluruDemo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedDemo, requestedRoomId, requestedInvite]);

  const handleSessionInvalid = useCallback(
    (payload: SocketErrorPayload) => {
      clearClientSession();
      setSession(null);
      setSessionNotice(`${payload.message} Switched to read-only demo prompt.`);
      pushActivity({ kind: "system", source: "server", message: payload.message });
    },
    [pushActivity]
  );

  const socket = useRoomSocket({
    token: session?.sessionToken ?? null,
    enabled: Boolean(session && !isDemoMode),
    onState: (snapshot) => {
      setRoom(snapshot);
      setSelectedVenueId((prev) =>
        prev && snapshot.rankedVenues.some((v) => v.venue.id === prev)
          ? prev
          : snapshot.rankedVenues[0]?.venue.id ?? null
      );
      pushActivity({
        kind: "reranked",
        source: "server",
        message: `Synced room state v${snapshot.version} (${snapshot.rankedVenues.length} ranked venue(s)).`,
      });
    },
    onParticipantJoined: (evt) => {
      pushActivity({
        kind: "joined",
        source: "server",
        message: `${evt.participant.name} joined the room.`,
      });
    },
    onParticipantLeft: (evt) => {
      pushActivity({
        kind: "left",
        source: "server",
        message: `A participant left the room (${evt.participantId}).`,
      });
    },
    onPresence: (evt) => {
      setRoom((prev) => (prev ? { ...prev, presence: evt.presence, version: evt.version } : prev));
    },
    onError: (err) => {
      setGlobalError(err.message);
    },
    onSessionInvalid: handleSessionInvalid,
  });

  const selectedVenue = useMemo(
    () =>
      room?.rankedVenues.find((v) => v.venue.id === selectedVenueId) ??
      room?.rankedVenues[0] ??
      null,
    [room, selectedVenueId]
  );

  const detailsVenue = useMemo(() => {
    if (!detailsVenueId || !room) return null;
    const idx = room.rankedVenues.findIndex((v) => v.venue.id === detailsVenueId);
    if (idx === -1) return null;
    return { ranked: room.rankedVenues[idx], rankPosition: idx + 1 };
  }, [detailsVenueId, room]);

  const vetoTarget = useMemo(
    () => room?.rankedVenues.find((v) => v.venue.id === vetoTargetId) ?? null,
    [room, vetoTargetId]
  );

  const handleSelectVenue = (venueId: string) => {
    setSelectedVenueId(venueId);
    const venue = room?.rankedVenues.find((v) => v.venue.id === venueId);
    if (venue) {
      pushActivity({
        kind: "selected",
        source: "local",
        message: `Focused on ${venue.venue.name}.`,
      });
    }
  };

  const handleDiscoverVenues = async () => {
    if (!session || isDemoMode) {
      setRoomModalMode("create");
      return;
    }
    setDiscovering(true);
    setGlobalError(null);
    try {
      const updated = await api.discoverAndSolve(
        session.roomId,
        {
          searchRadiusMeters: 3000,
          categories: [session.category ?? "cafe", "restaurant"],
          transportMode: "driving",
          maxVenues: 20,
          strategy,
        },
        session.sessionToken
      );
      setRoom(updated);
      setSelectedVenueId(updated.rankedVenues[0]?.venue.id ?? null);
      pushActivity({
        kind: "reranked",
        source: "server",
        message: `Discovered ${updated.venues.length} live OSM venues and ranked ${updated.rankedVenues.length}.`,
      });
    } catch (err) {
      setGlobalError(
        err instanceof ApiClientError ? err.message : "Live geospatial discovery failed."
      );
    } finally {
      setDiscovering(false);
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setPrefFeedback(null);
    setGlobalError(null);

    if (isDemoMode || !session) {
      setPrefFeedback("Create or join a live room to save personal preferences.");
      return;
    }

    setPrefSaving(true);
    const parsedConstraint = parseRawConstraintLocally(prefInput);
    try {
      if (socket.status === "connected") {
        const ack = await socket.updatePreferences({
          rawConstraint: prefInput.trim(),
          parsedConstraint,
        });
        if (!ack.ok) {
          throw new ApiClientError(ack.error.message, 400, ack.error.code);
        }
        setRoom(ack.data);
      } else {
        const updated = await api.updatePreferences(
          session.roomId,
          { rawConstraint: prefInput.trim(), parsedConstraint },
          session.sessionToken
        );
        setRoom(updated);
      }
      setPrefFeedback("Preferences updated and room synced.");
      notify({
        tone: "success",
        title: "Preferences saved",
        description: "Updated constraints synced to the room.",
      });
      pushActivity({
        kind: "preferences",
        source: "server",
        message: "Updated your preferences and reranked eligible venues.",
      });
    } catch (err) {
      setPrefFeedback(err instanceof Error ? err.message : "Failed to update preferences.");
    } finally {
      setPrefSaving(false);
    }
  };

  const handleConfirmVeto = async (venueId: string, reason: string) => {
    setVetoError(null);
    setVetoSubmitting(true);
    setReranking(true);

    try {
      if (isDemoMode || !session) {
        const nextVetoed = Array.from(new Set([...(room?.vetoedIds ?? []), venueId]));
        const solution = await api.solveFairness({
          participants: BENGALURU_DEMO_PARTICIPANTS,
          venues: BENGALURU_DEMO_VENUES,
          travelTimes: BENGALURU_DEMO_TRAVEL_TIMES,
          vetoedIds: nextVetoed,
          strategy,
        });
        const nextRoom = buildDemoRoomSnapshot(solution, nextVetoed);
        setRoom(nextRoom);
        setSelectedVenueId(nextRoom.rankedVenues[0]?.venue.id ?? null);
        const top = nextRoom.rankedVenues[0];
        const msg = top
          ? `Excluded "${venueId}". ${top.venue.name} is now #1 (${top.explanation})`
          : "All demo venues have been vetoed.";
        setLastVetoMessage(msg);
        pushActivity({
          kind: "veto",
          source: "server",
          message: `Demo veto applied via backend solver (${nextVetoed.length} excluded).`,
        });
        setVetoTargetId(null);
        return;
      }

      const payload = { venueId, ...(reason ? { reason } : {}) };
      let nextRoom: RoomSnapshot;
      if (socket.status === "connected") {
        const ack = await socket.vetoVenue(payload);
        if (!ack.ok) {
          throw new ApiClientError(ack.error.message, 400, ack.error.code);
        }
        nextRoom = ack.data;
      } else {
        const res = await api.vetoVenue(session.roomId, payload, session.sessionToken);
        nextRoom = res.room;
      }

      setRoom(nextRoom);
      setSelectedVenueId(nextRoom.rankedVenues[0]?.venue.id ?? null);
      const top = nextRoom.rankedVenues[0];
      setLastVetoMessage(
        top
          ? `Veto confirmed. ${top.venue.name} moved to #1 (${top.explanation})`
          : "All candidate venues are now vetoed."
      );
      notify({
        tone: "info",
        title: "Venue vetoed & reranked",
        description: top ? `${top.venue.name} is now #1.` : "No eligible venues remain.",
      });
      pushActivity({
        kind: "veto",
        source: "server",
        message: `Vetoed venue${reason ? ` ("${reason}")` : ""} and reranked room.`,
      });
      setVetoTargetId(null);
    } catch (err) {
      setVetoError(err instanceof Error ? err.message : "Failed to veto venue.");
    } finally {
      setVetoSubmitting(false);
      setReranking(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (session && socket.status === "connected") {
      await socket.leaveRoom();
    }
    clearClientSession();
    setSession(null);
    router.push("/");
  };

  const handleStrategyChange = async (next: FairnessStrategy) => {
    setStrategy(next);
    if (isDemoMode) {
      await loadBengaluruDemo(room?.vetoedIds ?? [], next);
    }
  };

  const copyInviteCode = async () => {
    if (!session?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(session.inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const parsedPreviewChips = parseRawConstraintLocally(prefInput);
  const myParticipant = session
    ? room?.participants.find((p) => p.id === session.participantId)
    : undefined;

  const presenceDotClass =
    isDemoMode
      ? "bg-amber-400"
      : socket.status === "connected"
        ? "bg-emerald-400"
        : socket.status === "connecting" || socket.status === "reconnecting"
          ? "bg-cyan-400 animate-pulse"
          : "bg-pink-400";

  const presenceLabel = isDemoMode
    ? "Synthetic Demo"
    : socket.status === "connected"
      ? "Live"
      : socket.status === "connecting"
        ? "Connecting"
        : socket.status === "reconnecting"
          ? "Reconnecting"
          : "Offline";

  const showParticipants = activeTab === "meetup" || activeTab === "participants";
  const showMap = activeTab === "meetup" || activeTab === "venues";
  const showVenues = activeTab === "meetup" || activeTab === "venues";
  const showRightRail = activeTab === "meetup" || activeTab === "mediator";
  const showActivity = activeTab === "activity";

  return (
    <div className="flex min-h-screen flex-col bg-[#05070e] text-slate-100 lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800/80 bg-[#070b15]/90 p-4 lg:flex">
        <BrandLogo size="sm" />

        <nav className="mt-8 flex-1 space-y-1.5" aria-label="Workspace navigation">
          {SIDEBAR_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-violet-400/30 bg-violet-500/15 text-violet-100 shadow-[0_0_20px_-10px_rgba(139,92,246,0.6)]"
                    : "border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-cyan-300" : ""}`} />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-800/80 pt-4">
          {session ? (
            <div className="rounded-xl border border-slate-800 bg-[#0b1120]/80 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Invite code</p>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-mono text-sm font-bold tracking-widest text-cyan-300">
                  {session.inviteCode}
                </span>
                <button
                  type="button"
                  onClick={copyInviteCode}
                  className="rounded p-1 text-slate-400 hover:text-white"
                  title="Copy invite code"
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              {myParticipant ? (
                <p className="mt-2 truncate text-xs text-slate-400">
                  You: <span className="text-slate-200">{myParticipant.name}</span>
                </p>
              ) : null}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-pink-400/25 bg-pink-500/10 py-1.5 text-xs font-medium text-pink-200 hover:bg-pink-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                Leave room
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setRoomModalMode("create")}
                className="mg-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold"
              >
                Create Live Room
              </button>
              <button
                type="button"
                onClick={() => setRoomModalMode("join")}
                className="mg-btn-secondary w-full rounded-xl py-2 text-xs font-medium"
              >
                Join with Code
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#070b15]/80 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <BrandLogo size="sm" showWordmark={false} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-bold text-slate-50 sm:text-lg">
                  {session?.roomName ?? (isDemoMode ? "Bengaluru Demo Meetup" : "Meetup Workspace")}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                  <span className={`h-1.5 w-1.5 rounded-full ${presenceDotClass}`} />
                  {presenceLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {room ? `v${room.version} · ${room.participants.length} participant(s)` : "Initializing workspace..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Participant avatar stack */}
            {room ? (
              <div className="hidden -space-x-2 sm:flex">
                {room.participants.slice(0, 5).map((p) => (
                  <span
                    key={p.id}
                    title={p.name}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#070b15] text-[10px] font-bold text-slate-950"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                ))}
              </div>
            ) : null}

            {session ? (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="mg-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <Share2 className="h-3.5 w-3.5 text-cyan-300" />
                Invite
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setActiveTab("activity")}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 hover:border-slate-700 hover:text-white"
              title="Activity notifications"
            >
              <Bell className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 hover:border-slate-700 hover:text-white"
              title="Solver settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Notices / Banners */}
        <div className="space-y-2 px-4 pt-3 sm:px-6">
          {sessionNotice ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <span>{sessionNotice}</span>
              <button type="button" onClick={() => setSessionNotice(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {globalError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-pink-400/30 bg-pink-500/10 px-4 py-2.5 text-xs text-pink-200">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {globalError}
              </span>
              <button
                type="button"
                onClick={() => (isDemoMode ? void loadBengaluruDemo() : setGlobalError(null))}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-pink-400/30 px-2.5 py-1 font-medium hover:bg-pink-500/20"
              >
                <RefreshCw className="h-3 w-3" />
                {isDemoMode ? "Retry" : "Dismiss"}
              </button>
            </div>
          ) : null}
        </div>

        {/* Workspace Content */}
        {loading ? (
          <div className="grid flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-2xl bg-slate-900/60 lg:col-span-8" />
            <div className="h-72 animate-pulse rounded-2xl bg-slate-900/60 lg:col-span-4" />
            <div className="h-48 animate-pulse rounded-2xl bg-slate-900/60 lg:col-span-12" />
          </div>
        ) : (
          <main className="grid flex-1 gap-5 p-4 sm:p-6 xl:grid-cols-12">
            {/* Main Center/Left Area */}
            <div className={`space-y-5 ${showRightRail ? "xl:col-span-8" : "xl:col-span-12"}`}>
              {/* Participants & Preferences */}
              {showParticipants && room ? (
                <section className="mg-glass rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        Participants &amp; Preferences
                      </h2>
                      <p className="text-xs text-slate-400">
                        {isDemoMode
                          ? "Approximate Bengaluru demo locations (synthetic fixture)."
                          : "Live participants and preference constraints synced via Socket.IO."}
                      </p>
                    </div>
                    {!isDemoMode ? (
                      <button
                        type="button"
                        disabled={discovering}
                        onClick={handleDiscoverVenues}
                        className="mg-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        {discovering ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        {discovering ? "Discovering..." : "Discover & Rank Venues"}
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {room.participants.map((p) => {
                      const online =
                        room.presence.find((pr) => pr.participantId === p.id)?.connected ?? false;
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-800/80 bg-[#070b15]/75 p-3.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                              style={{ backgroundColor: p.color }}
                            >
                              {p.name.slice(0, 2).toUpperCase()}
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#070b15] ${
                                  online ? "bg-emerald-400" : "bg-slate-500"
                                }`}
                              />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-100">
                                {p.name}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {p.lat.toFixed(3)}, {p.lng.toFixed(3)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {p.parsedConstraint?.dietary.map((d) => (
                              <span
                                key={d}
                                className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300"
                              >
                                {d}
                              </span>
                            ))}
                            {p.parsedConstraint?.maxBudgetINR ? (
                              <span className="rounded-md border border-cyan-400/25 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-200">
                                ≤₹{p.parsedConstraint.maxBudgetINR}
                              </span>
                            ) : null}
                            {p.parsedConstraint?.maxTravelMinutes ? (
                              <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-200">
                                ≤{p.parsedConstraint.maxTravelMinutes}m
                              </span>
                            ) : null}
                            {p.parsedConstraint?.vibePrefer.map((v) => (
                              <span
                                key={v}
                                className="rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300"
                              >
                                {v}
                              </span>
                            ))}
                            {p.parsedConstraint?.vibeAvoid.map((v) => (
                              <span
                                key={v}
                                className="rounded-md border border-pink-400/25 bg-pink-500/10 px-1.5 py-0.5 text-[10px] text-pink-200"
                              >
                                no {v}
                              </span>
                            ))}
                            {!p.parsedConstraint && p.rawConstraint ? (
                              <span className="text-[10px] italic text-slate-500">
                                Awaiting parse: {p.rawConstraint}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Personal preference editor (live rooms) */}
                  {session && !isDemoMode ? (
                    <form onSubmit={handleSavePreferences} className="mt-4 space-y-2 border-t border-slate-800/80 pt-4">
                      <label className="text-xs font-medium text-slate-300">
                        Update your preferences
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={prefInput}
                          onChange={(e) => setPrefInput(e.target.value)}
                          placeholder="e.g. Vegetarian, quiet cafe under ₹900, avoid loud, max 35 mins"
                          className="flex-1 rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={prefSaving}
                          className="mg-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                        >
                          {prefSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          Save &amp; Rerank
                        </button>
                      </div>
                      {parsedPreviewChips ? (
                        <p className="text-[10px] text-slate-500">
                          Parsed chips preview: {[
                            ...parsedPreviewChips.dietary,
                            parsedPreviewChips.maxBudgetINR ? `≤₹${parsedPreviewChips.maxBudgetINR}` : null,
                            parsedPreviewChips.maxTravelMinutes ? `≤${parsedPreviewChips.maxTravelMinutes}m` : null,
                            ...parsedPreviewChips.vibePrefer,
                            ...parsedPreviewChips.vibeAvoid.map((v) => `avoid:${v}`),
                          ]
                            .filter(Boolean)
                            .join(" · ") || "none detected"}
                        </p>
                      ) : null}
                      {prefFeedback ? (
                        <p className="text-xs text-emerald-300">{prefFeedback}</p>
                      ) : null}
                    </form>
                  ) : null}
                </section>
              ) : null}

              {/* Interactive Map */}
              {showMap && room ? (
                <div className="h-[360px] sm:h-[420px]">
                  <InteractiveMap
                    participants={room.participants}
                    rankedVenues={room.rankedVenues}
                    selectedVenueId={selectedVenue?.venue.id ?? null}
                    onSelectVenue={handleSelectVenue}
                    onOpenVenueDetails={(id) => setDetailsVenueId(id)}
                    isDemoMode={isDemoMode}
                  />
                </div>
              ) : null}

              {/* Ranked Venue Recommendations */}
              {showVenues && room ? (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-100">
                      Recommended Venues ({room.rankedVenues.length})
                    </h2>
                    {reranking ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-cyan-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Reranking...
                      </span>
                    ) : room.vetoedIds.length > 0 && isDemoMode ? (
                      <button
                        type="button"
                        onClick={() => void loadBengaluruDemo([])}
                        className="text-xs font-medium text-cyan-300 hover:underline"
                      >
                        Reset demo vetoes ({room.vetoedIds.length})
                      </button>
                    ) : null}
                  </div>

                  {room.rankedVenues.length === 0 ? (
                    <div className="mg-glass rounded-2xl p-8 text-center">
                      <p className="text-sm font-semibold text-slate-200">
                        No ranked venues available
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {room.vetoedIds.length > 0
                          ? "All candidates are currently vetoed."
                          : "Click \"Discover & Rank Venues\" to fetch live OpenStreetMap cafes and OSRM travel times."}
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {room.rankedVenues.map((ranked, idx) => (
                        <VenueCard
                          key={ranked.venue.id}
                          ranked={ranked}
                          rankIndex={idx}
                          participants={room.participants}
                          isSelected={selectedVenue?.venue.id === ranked.venue.id}
                          onSelect={() => handleSelectVenue(ranked.venue.id)}
                          onOpenDetails={() => setDetailsVenueId(ranked.venue.id)}
                          onVeto={() => {
                            setVetoError(null);
                            setVetoTargetId(ranked.venue.id);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              {/* Activity Feed */}
              {showActivity ? (
                <section className="mg-glass rounded-2xl p-5">
                  <h2 className="text-sm font-semibold text-slate-100">Live Activity</h2>
                  <p className="text-xs text-slate-400">
                    Real-time room events and local UI focus actions.
                  </p>
                  <div className="mt-4 space-y-2">
                    {activity.length === 0 ? (
                      <p className="text-xs text-slate-500">No events yet.</p>
                    ) : (
                      activity.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#070b15]/70 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-start gap-2">
                            <span
                              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                item.source === "server" ? "bg-emerald-400" : "bg-cyan-400"
                              }`}
                            />
                            <p className="text-slate-200">{item.message}</p>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-500">
                            {new Date(item.timestamp).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              ) : null}
            </div>

            {/* Right Rail: Compromise Meter & AI Mediator */}
            {showRightRail && room ? (
              <div className="space-y-5 xl:col-span-4">
                <CompromiseMeter
                  venue={selectedVenue}
                  participants={room.participants}
                  strategy={room.lastSolverStrategy}
                />
                <MediatorPanel
                  selectedVenue={selectedVenue}
                  topVenue={room.rankedVenues[0] ?? null}
                  vetoedCount={room.vetoedIds.length}
                  warnings={room.warnings}
                  isProcessing={discovering || reranking}
                  lastVetoMessage={lastVetoMessage}
                  roomId={session?.roomId}
                  roomVersion={room.version}
                  sessionToken={session?.sessionToken}
                  isDemoMode={isDemoMode}
                />
              </div>
            ) : null}
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-800/90 bg-[#070b15]/95 px-2 py-2 backdrop-blur-xl lg:hidden"
        aria-label="Mobile workspace navigation"
      >
        {[
          { id: "meetup" as NavTab, label: "Map", icon: MapIcon },
          { id: "venues" as NavTab, label: "Venues", icon: Compass },
          { id: "participants" as NavTab, label: "People", icon: Users },
          { id: "mediator" as NavTab, label: "Mediator", icon: MessageSquareText },
          { id: "activity" as NavTab, label: "Activity", icon: Activity },
        ].map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-medium ${
                active ? "text-cyan-300" : "text-slate-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <RoomAccessModal
        mode={roomModalMode}
        initialInviteCode={requestedInvite ?? undefined}
        onClose={() => setRoomModalMode(null)}
        onSwitchMode={(next) => setRoomModalMode(next)}
      />

      <VenueDetailsModal
        ranked={detailsVenue?.ranked ?? null}
        rankPosition={detailsVenue?.rankPosition ?? null}
        participants={room?.participants ?? []}
        onClose={() => setDetailsVenueId(null)}
        onVeto={(id) => {
          setVetoError(null);
          setVetoTargetId(id);
        }}
      />

      <VetoConfirmDialog
        venue={vetoTarget}
        submitting={vetoSubmitting}
        error={vetoError}
        onCancel={() => {
          setVetoError(null);
          setVetoTargetId(null);
        }}
        onConfirm={(id, reason) => void handleConfirmVeto(id, reason)}
      />

      {/* Invite Modal */}
      <AnimatePresence>
        {inviteOpen && session ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
            onClick={() => setInviteOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="mg-glass-strong w-full max-w-sm rounded-2xl p-6 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-slate-50">Invite Friends</h3>
              <p className="mt-1 text-xs text-slate-400">
                Share this room code to join in real time.
              </p>
              <p className="mt-4 rounded-xl border border-violet-400/30 bg-[#070b15] py-3 font-mono text-2xl font-extrabold tracking-[0.2em] text-cyan-300">
                {session.inviteCode}
              </p>
              <button
                type="button"
                onClick={copyInviteCode}
                className="mg-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode ? "Copied!" : "Copy Invite Code"}
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Solver Strategy Settings Modal */}
      <AnimatePresence>
        {settingsOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
            onClick={() => setSettingsOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="mg-glass-strong w-full max-w-sm rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-50">Solver Settings</h3>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Select the deterministic optimization strategy.
              </p>
              <div className="mt-4 space-y-2">
                {(
                  [
                    {
                      id: "weighted_normalized",
                      label: "Weighted Normalized (Default)",
                      desc: "Balanced avg, worst-case, gap, preferences & regret.",
                    },
                    {
                      id: "minimax",
                      label: "Minimax Fairness",
                      desc: "Strictly minimizes the longest individual commute.",
                    },
                    {
                      id: "regret_lexicographic",
                      label: "Regret-Aware Lexicographic",
                      desc: "Minimizes worst opportunity cost relative to best option.",
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      void handleStrategyChange(item.id);
                      setSettingsOpen(false);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      strategy === item.id
                        ? "border-cyan-400/45 bg-cyan-500/10"
                        : "border-slate-800 bg-[#070b15]/70 hover:border-slate-700"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-100">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{item.desc}</p>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
