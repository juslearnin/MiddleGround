import {
  PARTICIPANT_COLORS,
  type CreateRoomRequest,
  type FairnessStrategy,
  type GeospatialSolveResponse,
  type GuestSessionResponse,
  type JoinRoomRequest,
  type Participant,
  type RankedVenue,
  type RoomAuthResponse,
  type RoomDiscoveryConfig,
  type RoomDiscoverAndSolveRequest,
  type RoomParticipantPresence,
  type RoomSnapshot,
  type RoomStatus,
  type TravelTimeResult,
  type UpdatePreferencesRequest,
  type Venue,
  type VetoRecord,
  type VetoVenueRequest,
} from "@middleground/shared";
import { env } from "../../config/env";
import { reoptimizeAfterVeto, solveFairness } from "../../fairness";
import { AppError } from "../../middleware/errorHandler";
import { geospatialPipeline, ProviderRequestError } from "../geospatial";
import {
  generateInviteCode,
  generateParticipantId,
  generateRoomId,
  generateSessionToken,
  hashSessionToken,
  secureHashEquals,
} from "./session";

export interface StoredGuestSession {
  tokenHash: string;
  roomId: string;
  participantId: string;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
}

export interface AuthenticatedSession {
  tokenHash: string;
  roomId: string;
  participantId: string;
  expiresAt: number;
}

interface InternalRoomState {
  id: string;
  inviteCode: string;
  version: number;
  /** Monotonic generation counter incremented whenever inputs affecting discovery/ranking change. */
  mutationSeq: number;
  participants: Participant[];
  presence: Map<string, RoomParticipantPresence>;
  venues: Venue[];
  travelTimes: TravelTimeResult[];
  rankedVenues: RankedVenue[];
  eliminatedVenues: RankedVenue[];
  vetoRecords: VetoRecord[];
  status: RoomStatus;
  stale: boolean;
  staleReason: string | null;
  discoveryConfig: RoomDiscoveryConfig | null;
  lastSolverStrategy: FairnessStrategy | null;
  warnings: string[];
  createdAt: number;
  updatedAt: number;
}

export type DiscoverAndSolveFn = (input: {
  participants: Participant[];
  searchRadiusMeters: number;
  categories: RoomDiscoveryConfig["categories"];
  transportMode: RoomDiscoveryConfig["transportMode"];
  maxVenues: number;
  vetoedIds: string[];
  strategy: FairnessStrategy;
}) => Promise<GeospatialSolveResponse>;

export interface RoomServiceDeps {
  sessionTtlMs?: number;
  now?: () => number;
  discoverAndSolve?: DiscoverAndSolveFn;
}

function toSnapshot(room: InternalRoomState): RoomSnapshot {
  return {
    id: room.id,
    version: room.version,
    participants: room.participants.map((p) => ({
      ...p,
      parsedConstraint: p.parsedConstraint
        ? {
            dietary: [...p.parsedConstraint.dietary],
            maxBudgetINR: p.parsedConstraint.maxBudgetINR,
            vibeAvoid: [...p.parsedConstraint.vibeAvoid],
            vibePrefer: [...p.parsedConstraint.vibePrefer],
            maxTravelMinutes: p.parsedConstraint.maxTravelMinutes,
          }
        : null,
    })),
    presence: Array.from(room.presence.values()).map((p) => ({ ...p })),
    venues: room.venues.map((v) => ({ ...v, tags: [...v.tags] })),
    travelTimes: room.travelTimes.map((t) => ({ ...t })),
    rankedVenues: room.rankedVenues.map((r) => ({ ...r })),
    eliminatedVenues: room.eliminatedVenues.map((r) => ({ ...r })),
    vetoedIds: Array.from(new Set(room.vetoRecords.map((r) => r.venueId))),
    status: room.status,
    stale: room.stale,
    staleReason: room.staleReason,
    discoveryConfig: room.discoveryConfig ? { ...room.discoveryConfig } : null,
    lastSolverStrategy: room.lastSolverStrategy,
    warnings: [...room.warnings],
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

function hasCompleteTravelTimes(
  participants: readonly Participant[],
  venues: readonly Venue[],
  travelTimes: readonly TravelTimeResult[]
): boolean {
  if (participants.length === 0 || venues.length === 0) return false;
  const pairs = new Set(travelTimes.map((t) => `${t.participantId}::${t.venueId}`));
  for (const venue of venues) {
    for (const participant of participants) {
      if (!pairs.has(`${participant.id}::${venue.id}`)) {
        return false;
      }
    }
  }
  return true;
}

export function createRoomService(deps: RoomServiceDeps = {}) {
  const sessionTtlMs = deps.sessionTtlMs ?? env.guestSessionTtlMs;
  const now = deps.now ?? (() => Date.now());
  const discoverAndSolve: DiscoverAndSolveFn =
    deps.discoverAndSolve ?? ((input) => geospatialPipeline.discoverAndSolve(input));

  const rooms = new Map<string, InternalRoomState>();
  const roomIdByInviteCode = new Map<string, string>();
  const sessions = new Map<string, StoredGuestSession>();
  const roomLocks = new Map<string, Promise<void>>();

  async function withRoomLock<T>(roomId: string, fn: () => Promise<T> | T): Promise<T> {
    const previous = roomLocks.get(roomId) ?? Promise.resolve();
    const run = previous.then(fn, fn);
    roomLocks.set(
      roomId,
      run.then(
        () => undefined,
        () => undefined
      )
    );
    return run;
  }

  function getRoomOrThrow(roomId: string): InternalRoomState {
    const room = rooms.get(roomId);
    if (!room) {
      throw new AppError(`Room "${roomId}" not found.`, 404, "ROOM_NOT_FOUND");
    }
    return room;
  }

  function issueSession(roomId: string, participantId: string, inviteCode: string): GuestSessionResponse {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const createdAt = now();
    const expiresAt = createdAt + sessionTtlMs;

    sessions.set(tokenHash, {
      tokenHash,
      roomId,
      participantId,
      createdAt,
      expiresAt,
      revokedAt: null,
    });

    return {
      roomId,
      inviteCode,
      participantId,
      sessionToken: rawToken,
      expiresAt,
    };
  }

  function validateStoredSession(
    candidateHash: string,
    expectedRoomId?: string,
    expectedParticipantId?: string
  ): AuthenticatedSession {
    if (!candidateHash || typeof candidateHash !== "string") {
      throw new AppError("Invalid guest session token.", 401, "INVALID_GUEST_SESSION");
    }

    const stored = sessions.get(candidateHash);
    if (!stored || !secureHashEquals(stored.tokenHash, candidateHash)) {
      throw new AppError("Invalid guest session token.", 401, "INVALID_GUEST_SESSION");
    }

    if (stored.revokedAt !== null) {
      throw new AppError("Guest session has been revoked.", 401, "GUEST_SESSION_REVOKED");
    }

    if (stored.expiresAt <= now()) {
      throw new AppError("Guest session has expired.", 401, "GUEST_SESSION_EXPIRED");
    }

    const room = rooms.get(stored.roomId);
    if (!room) {
      throw new AppError("Room associated with this session no longer exists.", 404, "ROOM_NOT_FOUND");
    }

    if (!room.participants.some((p) => p.id === stored.participantId)) {
      throw new AppError(
        "Participant is no longer a member of this room.",
        401,
        "GUEST_SESSION_REVOKED"
      );
    }

    if (expectedRoomId !== undefined && stored.roomId !== expectedRoomId) {
      throw new AppError(
        "Guest session is not authorized for this room.",
        403,
        "ROOM_ACCESS_DENIED"
      );
    }

    if (expectedParticipantId !== undefined && stored.participantId !== expectedParticipantId) {
      throw new AppError(
        "Guest session identity mismatch.",
        403,
        "ROOM_ACCESS_DENIED"
      );
    }

    return {
      tokenHash: stored.tokenHash,
      roomId: stored.roomId,
      participantId: stored.participantId,
      expiresAt: stored.expiresAt,
    };
  }

  function authenticateToken(rawToken: string | undefined, expectedRoomId?: string): AuthenticatedSession {
    if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length === 0) {
      throw new AppError("Missing guest session token.", 401, "INVALID_GUEST_SESSION");
    }

    const candidateHash = hashSessionToken(rawToken.trim());
    return validateStoredSession(candidateHash, expectedRoomId);
  }

  /**
   * Revalidates an already-authenticated socket/session against authoritative server state
   * (existence, token hash match, revocation, expiry, room existence, participant membership,
   * and matching room/participant identity).
   */
  function revalidateSession(session: AuthenticatedSession): AuthenticatedSession {
    return validateStoredSession(session.tokenHash, session.roomId, session.participantId);
  }

  /**
   * Returns remaining lifetime in ms using the server-side session record and clock.
   * Returns <= 0 when missing, revoked, or expired.
   */
  function getRemainingSessionTtlMs(session: AuthenticatedSession): number {
    const stored = sessions.get(session.tokenHash);
    if (!stored || !secureHashEquals(stored.tokenHash, session.tokenHash)) return 0;
    if (stored.revokedAt !== null) return 0;
    return stored.expiresAt - now();
  }

  function pickParticipantColor(room: InternalRoomState): string {
    return PARTICIPANT_COLORS[room.participants.length % PARTICIPANT_COLORS.length];
  }

  function createRoom(input: CreateRoomRequest): RoomAuthResponse {
    const timestamp = now();
    const roomId = generateRoomId();
    const inviteCode = generateInviteCode(new Set(roomIdByInviteCode.keys()));
    const participantId = generateParticipantId();

    const creator: Participant = {
      id: participantId,
      name: input.name,
      lat: input.lat,
      lng: input.lng,
      color: PARTICIPANT_COLORS[0],
      rawConstraint: input.rawConstraint ?? "",
      parsedConstraint: null,
    };

    const presence = new Map<string, RoomParticipantPresence>([
      [participantId, { participantId, connected: true, lastSeenAt: timestamp }],
    ]);

    const room: InternalRoomState = {
      id: roomId,
      inviteCode,
      version: 1,
      mutationSeq: 1,
      participants: [creator],
      presence,
      venues: [],
      travelTimes: [],
      rankedVenues: [],
      eliminatedVenues: [],
      vetoRecords: [],
      status: "idle",
      stale: false,
      staleReason: null,
      discoveryConfig: null,
      lastSolverStrategy: null,
      warnings: [],
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    rooms.set(roomId, room);
    roomIdByInviteCode.set(inviteCode, roomId);

    const session = issueSession(roomId, participantId, inviteCode);
    return {
      session,
      room: toSnapshot(room),
    };
  }

  async function joinRoom(input: JoinRoomRequest): Promise<RoomAuthResponse & { participant: Participant }> {
    const normalizedCode = input.inviteCode.trim().toUpperCase();
    const roomId = roomIdByInviteCode.get(normalizedCode);
    if (!roomId) {
      throw new AppError("Invalid room invite code.", 404, "INVALID_INVITE_CODE");
    }

    return withRoomLock(roomId, () => {
      const room = getRoomOrThrow(roomId);
      const timestamp = now();
      const participantId = generateParticipantId();

      const participant: Participant = {
        id: participantId,
        name: input.name,
        lat: input.lat,
        lng: input.lng,
        color: pickParticipantColor(room),
        rawConstraint: input.rawConstraint ?? "",
        parsedConstraint: null,
      };

      room.participants.push(participant);
      room.presence.set(participantId, {
        participantId,
        connected: false,
        lastSeenAt: timestamp,
      });

      // Do not reuse incomplete travel-time data for a newly joined participant.
      if (room.venues.length > 0 || room.rankedVenues.length > 0) {
        room.stale = true;
        room.staleReason =
          "A new participant joined after discovery. Run fresh geospatial discovery to compute accurate travel times.";
      }

      room.version += 1;
      room.mutationSeq += 1;
      room.updatedAt = timestamp;

      const session = issueSession(roomId, participantId, room.inviteCode);
      return {
        session,
        room: toSnapshot(room),
        participant: { ...participant },
      };
    });
  }

  function getRoomSnapshot(session: AuthenticatedSession): RoomSnapshot {
    const room = getRoomOrThrow(session.roomId);
    return toSnapshot(room);
  }

  async function setPresence(
    session: AuthenticatedSession,
    connected: boolean
  ): Promise<RoomSnapshot | null> {
    return withRoomLock(session.roomId, () => {
      const room = getRoomOrThrow(session.roomId);
      // Prevent delayed disconnect/connect callbacks from resurrecting a departed participant.
      if (!room.participants.some((p) => p.id === session.participantId)) {
        return null;
      }

      const timestamp = now();
      room.presence.set(session.participantId, {
        participantId: session.participantId,
        connected,
        lastSeenAt: timestamp,
      });
      room.version += 1;
      room.updatedAt = timestamp;
      return toSnapshot(room);
    });
  }

  async function updatePreferences(
    session: AuthenticatedSession,
    input: UpdatePreferencesRequest
  ): Promise<RoomSnapshot> {
    return withRoomLock(session.roomId, () => {
      const verified = revalidateSession(session);
      const room = getRoomOrThrow(verified.roomId);
      const participant = room.participants.find((p) => p.id === verified.participantId);
      if (!participant) {
        throw new AppError("Participant not found in room.", 404, "ROOM_ACCESS_DENIED");
      }

      participant.rawConstraint = input.rawConstraint;
      participant.parsedConstraint = input.parsedConstraint
        ? {
            dietary: [...input.parsedConstraint.dietary],
            maxBudgetINR: input.parsedConstraint.maxBudgetINR,
            vibeAvoid: [...input.parsedConstraint.vibeAvoid],
            vibePrefer: [...input.parsedConstraint.vibePrefer],
            maxTravelMinutes: input.parsedConstraint.maxTravelMinutes,
          }
        : null;

      room.mutationSeq += 1;

      if (
        room.venues.length > 0 &&
        !room.stale &&
        hasCompleteTravelTimes(room.participants, room.venues, room.travelTimes)
      ) {
        const solution = solveFairness({
          participants: room.participants,
          venues: room.venues,
          travelTimes: room.travelTimes,
          vetoedIds: room.vetoRecords.map((r) => r.venueId),
          strategy: room.lastSolverStrategy ?? "weighted_normalized",
        });
        room.rankedVenues = solution.rankedVenues;
        room.eliminatedVenues = solution.eliminatedVenues;
        room.warnings = solution.warnings;
        room.lastSolverStrategy = solution.strategy;
      }

      room.version += 1;
      room.updatedAt = now();
      return toSnapshot(room);
    });
  }

  async function vetoVenue(
    session: AuthenticatedSession,
    input: VetoVenueRequest
  ): Promise<{ room: RoomSnapshot; added: boolean; message: string }> {
    return withRoomLock(session.roomId, () => {
      const verified = revalidateSession(session);
      const room = getRoomOrThrow(verified.roomId);

      if (!room.venues.some((v) => v.id === input.venueId)) {
        throw new AppError(
          `Venue "${input.venueId}" does not exist in this room's candidate set.`,
          404,
          "VENUE_NOT_FOUND"
        );
      }

      const result = reoptimizeAfterVeto(
        {
          participants: room.participants,
          venues: room.venues,
          travelTimes: room.travelTimes,
          vetoedIds: room.vetoRecords.map((r) => r.venueId),
          strategy: room.lastSolverStrategy ?? "weighted_normalized",
        },
        room.vetoRecords,
        {
          venueId: input.venueId,
          participantId: session.participantId,
          reason: input.reason,
          timestamp: now(),
        }
      );

      room.vetoRecords = result.vetoRecords;
      if (!room.stale) {
        room.rankedVenues = result.solution.rankedVenues;
        room.eliminatedVenues = result.solution.eliminatedVenues;
        room.warnings = result.solution.warnings;
        room.lastSolverStrategy = result.solution.strategy;
      }

      if (result.added) {
        room.version += 1;
        room.mutationSeq += 1;
        room.updatedAt = now();
      }

      return {
        room: toSnapshot(room),
        added: result.added,
        message: result.message,
      };
    });
  }

  async function discoverAndSolveForRoom(
    session: AuthenticatedSession,
    input: RoomDiscoverAndSolveRequest
  ): Promise<RoomSnapshot> {
    const config: RoomDiscoveryConfig = {
      searchRadiusMeters: input.searchRadiusMeters ?? 3000,
      categories: input.categories ?? ["cafe", "restaurant"],
      transportMode: input.transportMode ?? "driving",
      maxVenues: input.maxVenues ?? 30,
    };
    const strategy: FairnessStrategy = input.strategy ?? "weighted_normalized";

    // Capture authoritative inputs & generation counter under lock.
    const { capturedGeneration, participantsSnapshot, vetoedIdsSnapshot } = await withRoomLock(
      session.roomId,
      () => {
        const room = getRoomOrThrow(session.roomId);
        room.status = "solving";
        room.updatedAt = now();
        return {
          capturedGeneration: room.mutationSeq,
          participantsSnapshot: room.participants.map((p) => ({
            ...p,
            parsedConstraint: p.parsedConstraint
              ? {
                  dietary: [...p.parsedConstraint.dietary],
                  maxBudgetINR: p.parsedConstraint.maxBudgetINR,
                  vibeAvoid: [...p.parsedConstraint.vibeAvoid],
                  vibePrefer: [...p.parsedConstraint.vibePrefer],
                  maxTravelMinutes: p.parsedConstraint.maxTravelMinutes,
                }
              : null,
          })),
          vetoedIdsSnapshot: Array.from(new Set(room.vetoRecords.map((r) => r.venueId))),
        };
      }
    );

    let result: GeospatialSolveResponse;
    try {
      result = await discoverAndSolve({
        participants: participantsSnapshot,
        searchRadiusMeters: config.searchRadiusMeters,
        categories: config.categories,
        transportMode: config.transportMode,
        maxVenues: config.maxVenues,
        vetoedIds: vetoedIdsSnapshot,
        strategy,
      });
    } catch (err) {
      // Preserve previous valid room state on provider failure.
      await withRoomLock(session.roomId, () => {
        const room = rooms.get(session.roomId);
        if (room && room.mutationSeq === capturedGeneration) {
          room.status = "idle";
          room.updatedAt = now();
        }
      });

      if (err instanceof ProviderRequestError) {
        const statusCode = err.isTimeout ? 504 : 502;
        throw new AppError(err.message, statusCode, "ROOM_DISCOVERY_FAILED");
      }
      if (err instanceof AppError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : "Room geospatial discovery failed.";
      throw new AppError(message, 502, "ROOM_DISCOVERY_FAILED");
    }

    // Commit only if no newer room mutation occurred while discovery was in flight.
    return withRoomLock(session.roomId, () => {
      const room = getRoomOrThrow(session.roomId);
      if (room.mutationSeq !== capturedGeneration) {
        room.status = "idle";
        room.updatedAt = now();
        throw new AppError(
          "Room state changed while discovery was running. Discarded stale result; please retry.",
          409,
          "ROOM_VERSION_CONFLICT"
        );
      }

      room.venues = result.discovery.venues;
      room.travelTimes = result.discovery.travelTimes;
      room.rankedVenues = result.solution.rankedVenues;
      room.eliminatedVenues = result.solution.eliminatedVenues;
      room.warnings = [...result.discovery.warnings, ...result.solution.warnings];
      room.discoveryConfig = config;
      room.lastSolverStrategy = result.solution.strategy;
      room.stale = false;
      room.staleReason = null;
      room.status = "idle";
      room.version += 1;
      room.mutationSeq += 1;
      room.updatedAt = now();

      return toSnapshot(room);
    });
  }

  async function leaveRoom(session: AuthenticatedSession): Promise<RoomSnapshot> {
    return withRoomLock(session.roomId, () => {
      const verified = revalidateSession(session);
      const room = getRoomOrThrow(verified.roomId);
      const stored = sessions.get(verified.tokenHash);
      if (stored) {
        stored.revokedAt = now();
      }

      room.participants = room.participants.filter((p) => p.id !== session.participantId);
      room.presence.delete(session.participantId);
      room.mutationSeq += 1;

      if (room.participants.length === 0) {
        room.rankedVenues = [];
        room.eliminatedVenues = [];
        room.stale = true;
        room.staleReason = "No participants remain in the room.";
      } else if (
        room.venues.length > 0 &&
        !room.stale &&
        hasCompleteTravelTimes(room.participants, room.venues, room.travelTimes)
      ) {
        const solution = solveFairness({
          participants: room.participants,
          venues: room.venues,
          travelTimes: room.travelTimes,
          vetoedIds: room.vetoRecords.map((r) => r.venueId),
          strategy: room.lastSolverStrategy ?? "weighted_normalized",
        });
        room.rankedVenues = solution.rankedVenues;
        room.eliminatedVenues = solution.eliminatedVenues;
        room.warnings = solution.warnings;
      } else if (room.venues.length > 0) {
        room.stale = true;
        room.staleReason =
          "Participant left and existing travel-time data is incomplete; rediscovery is required.";
      }

      room.version += 1;
      room.updatedAt = now();
      return toSnapshot(room);
    });
  }

  /**
   * Test-only helper to inspect stored session record (never exposed via HTTP or Socket.IO).
   */
  function getStoredSessionForTesting(rawToken: string): StoredGuestSession | undefined {
    return sessions.get(hashSessionToken(rawToken));
  }

  return {
    createRoom,
    joinRoom,
    authenticateToken,
    revalidateSession,
    getRemainingSessionTtlMs,
    getRoomSnapshot,
    setPresence,
    updatePreferences,
    vetoVenue,
    discoverAndSolveForRoom,
    leaveRoom,
    getStoredSessionForTesting,
  };
}

export type RoomService = ReturnType<typeof createRoomService>;
export const roomService = createRoomService();
