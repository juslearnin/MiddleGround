import type {
  Participant,
  RoomParticipantJoinedEvent,
  RoomParticipantLeftEvent,
  RoomPresenceEvent,
  RoomSnapshot,
} from "@middleground/shared";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import {
  SocketLeaveRoomSchema,
  UpdatePreferencesRequestSchema,
  VetoVenueRequestSchema,
  type SocketAck,
} from "@middleground/shared";
import { AppError } from "../middleware/errorHandler";
import {
  roomService as defaultRoomService,
  type AuthenticatedSession,
  type RoomService,
} from "../services/rooms";

export interface RoomBroadcaster {
  emitState: (room: RoomSnapshot) => void;
  emitParticipantJoined: (room: RoomSnapshot, participant: Participant) => void;
  emitParticipantLeft: (room: RoomSnapshot, participantId: string) => void;
  emitPresence: (room: RoomSnapshot) => void;
}

interface VerifiedSocketData {
  session: AuthenticatedSession;
}

const roomChannel = (roomId: string): string => `room:${roomId}`;

function formatError(err: unknown): { code: string; message: string } {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message };
  }
  return {
    code: "INTERNAL_ERROR",
    message: err instanceof Error ? err.message : "An unexpected error occurred.",
  };
}

function extractHandshakeToken(socket: Socket): string | undefined {
  const auth = socket.handshake.auth as { token?: unknown } | undefined;
  if (typeof auth?.token === "string" && auth.token.trim().length > 0) {
    return auth.token.trim();
  }
  const header = socket.handshake.headers.authorization;
  if (typeof header === "string") {
    const parts = header.trim().split(/\s+/);
    if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
      return parts[1];
    }
  }
  return undefined;
}

export function initSocket(
  httpServer: HttpServer,
  allowedOrigins: readonly string[],
  service: RoomService = defaultRoomService
): { io: Server; broadcaster: RoomBroadcaster } {
  const io = new Server(httpServer, {
    cors: {
      origin: [...allowedOrigins],
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  const broadcaster: RoomBroadcaster = {
    emitState(room) {
      io.to(roomChannel(room.id)).emit("room:state", room);
    },
    emitParticipantJoined(room, participant) {
      const presence = room.presence.find((p) => p.participantId === participant.id) ?? {
        participantId: participant.id,
        connected: false,
        lastSeenAt: room.updatedAt,
      };
      const payload: RoomParticipantJoinedEvent = {
        roomId: room.id,
        version: room.version,
        participant,
        presence,
      };
      io.to(roomChannel(room.id)).emit("room:participant-joined", payload);
    },
    emitParticipantLeft(room, participantId) {
      const payload: RoomParticipantLeftEvent = {
        roomId: room.id,
        version: room.version,
        participantId,
      };
      io.to(roomChannel(room.id)).emit("room:participant-left", payload);
    },
    emitPresence(room) {
      const payload: RoomPresenceEvent = {
        roomId: room.id,
        version: room.version,
        presence: room.presence,
      };
      io.to(roomChannel(room.id)).emit("room:presence", payload);
    },
  };

  // Authenticate every Socket.IO connection before joining any room.
  io.use((socket, next) => {
    try {
      const token = extractHandshakeToken(socket);
      const session = service.authenticateToken(token);
      (socket.data as VerifiedSocketData).session = session;
      next();
    } catch (err) {
      const formatted = formatError(err);
      const authError = new Error(formatted.message) as Error & { data?: unknown };
      authError.data = formatted;
      next(authError);
    }
  });

  io.on("connection", (socket) => {
    const { session } = socket.data as VerifiedSocketData;
    const channel = roomChannel(session.roomId);

    void socket.join(channel);
    console.log(
      `[Socket.io] Connected: ${socket.id} (room=${session.roomId}, participant=${session.participantId})`
    );

    void service
      .setPresence(session, true)
      .then((snapshot) => {
        socket.emit("room:state", snapshot);
        socket.to(channel).emit("room:presence", {
          roomId: snapshot.id,
          version: snapshot.version,
          presence: snapshot.presence,
        } satisfies RoomPresenceEvent);
      })
      .catch((err) => {
        socket.emit("room:error", { ...formatError(err), roomId: session.roomId });
      });

    socket.on(
      "room:preference:update",
      async (payload: unknown, ack?: (response: SocketAck<RoomSnapshot>) => void) => {
        const parsed = UpdatePreferencesRequestSchema.safeParse(payload);
        if (!parsed.success) {
          const message = parsed.error.issues
            .map((i) => `${i.path.join(".") || "payload"}: ${i.message}`)
            .join("; ");
          const error = { code: "VALIDATION_ERROR", message, roomId: session.roomId };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
          return;
        }

        try {
          const snapshot = await service.updatePreferences(session, parsed.data);
          broadcaster.emitState(snapshot);
          ack?.({ ok: true, data: snapshot });
        } catch (err) {
          const error = { ...formatError(err), roomId: session.roomId };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
        }
      }
    );

    socket.on(
      "room:veto:create",
      async (payload: unknown, ack?: (response: SocketAck<RoomSnapshot>) => void) => {
        const parsed = VetoVenueRequestSchema.safeParse(payload);
        if (!parsed.success) {
          const message = parsed.error.issues
            .map((i) => `${i.path.join(".") || "payload"}: ${i.message}`)
            .join("; ");
          const error = { code: "VALIDATION_ERROR", message, roomId: session.roomId };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
          return;
        }

        try {
          const { room } = await service.vetoVenue(session, parsed.data);
          broadcaster.emitState(room);
          ack?.({ ok: true, data: room });
        } catch (err) {
          const error = { ...formatError(err), roomId: session.roomId };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
        }
      }
    );

    socket.on(
      "room:leave",
      async (payload: unknown, ack?: (response: SocketAck<RoomSnapshot>) => void) => {
        const parsed = SocketLeaveRoomSchema.safeParse(payload ?? {});
        if (!parsed.success) {
          const error = {
            code: "VALIDATION_ERROR",
            message: "Invalid room:leave payload.",
            roomId: session.roomId,
          };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
          return;
        }

        try {
          const snapshot = await service.leaveRoom(session);
          broadcaster.emitParticipantLeft(snapshot, session.participantId);
          broadcaster.emitState(snapshot);
          ack?.({ ok: true, data: snapshot });
          void socket.leave(channel);
          socket.disconnect(true);
        } catch (err) {
          const error = { ...formatError(err), roomId: session.roomId };
          socket.emit("room:error", error);
          ack?.({ ok: false, error });
        }
      }
    );

    socket.on("disconnect", (reason) => {
      console.log(
        `[Socket.io] Disconnected: ${socket.id} (${reason}, participant=${session.participantId})`
      );

      // Keep participant and session valid on transient disconnect so they can reconnect.
      void service
        .setPresence(session, false)
        .then((snapshot) => {
          broadcaster.emitPresence(snapshot);
        })
        .catch(() => {
          // Participant may already have explicitly left via room:leave (session revoked).
        });
    });
  });

  return { io, broadcaster };
}
