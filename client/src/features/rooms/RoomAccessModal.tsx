"use client";

import type { RoomAuthResponse } from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy, Loader2, MapPin, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiClientError } from "@/lib/api";
import { BENGALURU_AREA_PRESETS } from "@/lib/demoData";
import { saveClientSession } from "@/lib/sessionStorage";

export type RoomModalMode = "create" | "join" | null;

interface RoomAccessModalProps {
  mode: RoomModalMode;
  initialInviteCode?: string;
  onClose: () => void;
  onSwitchMode: (mode: "create" | "join") => void;
}

export function RoomAccessModal({
  mode,
  initialInviteCode,
  onClose,
  onSwitchMode,
}: RoomAccessModalProps) {
  const router = useRouter();

  const [displayName, setDisplayName] = useState("");
  const [roomName, setRoomName] = useState("Weekend Meetup");
  const [city] = useState("Bengaluru");
  const [category, setCategory] = useState<"cafe" | "restaurant">("cafe");
  const [areaIndex, setAreaIndex] = useState(0);
  const [rawConstraint, setRawConstraint] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInviteCode?.toUpperCase() ?? "");

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode.toUpperCase());
    }
  }, [initialInviteCode]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAuth, setCreatedAuth] = useState<RoomAuthResponse | null>(null);
  const [copiedField, setCopiedField] = useState<"code" | "link" | null>(null);

  const resetAndClose = () => {
    setError(null);
    setCreatedAuth(null);
    setSubmitting(false);
    onClose();
  };

  const handleCopy = async (value: string, field: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError("Please enter your name so friends can identify you.");
      return;
    }

    const area = BENGALURU_AREA_PRESETS[areaIndex];
    setSubmitting(true);
    try {
      const auth = await api.createRoom({
        name: trimmedName,
        lat: area.lat,
        lng: area.lng,
        rawConstraint: rawConstraint.trim(),
      });

      saveClientSession({
        ...auth.session,
        roomName: roomName.trim() || "Weekend Meetup",
        city,
        category,
      });

      setCreatedAuth(auth);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create room. Please ensure the backend server is running."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = displayName.trim();
    const cleanedCode = inviteCode.trim().toUpperCase();
    if (!cleanedCode || cleanedCode.length < 6) {
      setError("Enter a valid invite code (at least 6 alphanumeric characters).");
      return;
    }
    if (!trimmedName) {
      setError("Please enter your name before joining.");
      return;
    }

    const area = BENGALURU_AREA_PRESETS[areaIndex];
    setSubmitting(true);
    try {
      const auth = await api.joinRoom({
        inviteCode: cleanedCode,
        name: trimmedName,
        lat: area.lat,
        lng: area.lng,
        rawConstraint: rawConstraint.trim(),
      });

      saveClientSession({
        ...auth.session,
        city,
      });

      resetAndClose();
      router.push(`/workspace?room=${encodeURIComponent(auth.room.id)}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to join room. Check the invite code and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inviteLink =
    createdAuth && typeof window !== "undefined"
      ? `${window.location.origin}/workspace?invite=${encodeURIComponent(createdAuth.session.inviteCode)}`
      : "";

  return (
    <AnimatePresence>
      {mode ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={resetAndClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={createdAuth ? "Invite friends" : mode === "create" ? "Create room" : "Join room"}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="mg-glass-strong relative w-full max-w-lg rounded-2xl p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={resetAndClose}
              aria-label="Close modal"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800/80 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {createdAuth ? (
              <div className="space-y-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Room created
                  </span>
                  <h2 className="mt-3 text-2xl font-bold text-slate-50">
                    Invite your friends
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Share this invite code so everyone can add their location and preferences.
                  </p>
                </div>

                <div className="rounded-2xl border border-violet-400/30 bg-[#070b15]/90 p-5 text-center">
                  <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400">
                    Invite Code
                  </p>
                  <p className="mt-2 font-mono text-3xl font-extrabold tracking-[0.22em] text-cyan-300">
                    {createdAuth.session.inviteCode}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(createdAuth.session.inviteCode, "code")}
                      className="mg-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      {copiedField === "code" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === "code" ? "Copied code" : "Copy code"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(inviteLink, "link")}
                      className="mg-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                    >
                      {copiedField === "link" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === "link" ? "Copied link" : "Copy invite link"}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-4 w-4 text-violet-300" />
                    Participants joined
                  </span>
                  <span className="font-semibold text-white">
                    {createdAuth.room.participants.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const id = createdAuth.room.id;
                    resetAndClose();
                    router.push(`/workspace?room=${encodeURIComponent(id)}`);
                  }}
                  className="mg-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
                >
                  Enter Workspace
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-5 mt-6 flex gap-2 rounded-xl border border-slate-800/80 bg-[#070b15]/80 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      onSwitchMode("create");
                    }}
                    className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                      mode === "create"
                        ? "bg-violet-500/25 text-violet-100 shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Create Room
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      onSwitchMode("join");
                    }}
                    className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                      mode === "join"
                        ? "bg-cyan-500/20 text-cyan-100 shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Join Room
                  </button>
                </div>

                <form
                  onSubmit={mode === "create" ? handleCreateSubmit : handleJoinSubmit}
                  className="space-y-4"
                >
                  {mode === "join" ? (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Invite code
                      </label>
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="e.g. ABCD2345"
                        className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 font-mono text-sm uppercase tracking-widest text-cyan-200 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          Room name
                        </label>
                        <input
                          type="text"
                          value={roomName}
                          onChange={(e) => setRoomName(e.target.value)}
                          placeholder="Weekend Meetup"
                          className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          Meetup category
                        </label>
                        <select
                          value={category}
                          onChange={(e) =>
                            setCategory(e.target.value as "cafe" | "restaurant")
                          }
                          className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
                        >
                          <option value="cafe">Cafes</option>
                          <option value="restaurant">Restaurants</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Your name
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Aarav"
                        className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Area ({city})
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-cyan-300" />
                        <select
                          value={areaIndex}
                          onChange={(e) => setAreaIndex(Number(e.target.value))}
                          className="w-full appearance-none rounded-xl border border-slate-700/80 bg-[#070b15]/90 py-2.5 pl-9 pr-3 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
                        >
                          {BENGALURU_AREA_PRESETS.map((preset, idx) => (
                            <option key={preset.label} value={idx}>
                              {preset.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Initial preferences (optional)
                    </label>
                    <input
                      type="text"
                      value={rawConstraint}
                      onChange={(e) => setRawConstraint(e.target.value)}
                      placeholder="e.g. Vegetarian, quiet cafe under ₹900, max 35 mins"
                      className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                    />
                  </div>

                  {error ? (
                    <div className="rounded-xl border border-pink-400/30 bg-pink-500/10 px-3.5 py-2.5 text-xs text-pink-200">
                      {error}
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mg-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {mode === "create" ? "Creating room..." : "Joining room..."}
                      </>
                    ) : mode === "create" ? (
                      "Create Room"
                    ) : (
                      "Join Room"
                    )}
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
