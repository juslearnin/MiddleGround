"use client";

import type {
  RoomParticipantJoinedEvent,
  RoomParticipantLeftEvent,
  RoomPresenceEvent,
  RoomSnapshot,
  SocketAck,
  SocketErrorPayload,
  UpdatePreferencesRequest,
  VetoVenueRequest,
} from "@middleground/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

const SOCKET_URL = (process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000").replace(
  /\/+$/,
  ""
);

export type SocketConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

interface UseRoomSocketOptions {
  token: string | null;
  enabled: boolean;
  onState: (snapshot: RoomSnapshot) => void;
  onParticipantJoined?: (event: RoomParticipantJoinedEvent) => void;
  onParticipantLeft?: (event: RoomParticipantLeftEvent) => void;
  onPresence?: (event: RoomPresenceEvent) => void;
  onError?: (error: SocketErrorPayload) => void;
  onSessionInvalid?: (error: SocketErrorPayload) => void;
}

const INVALID_SESSION_CODES = new Set([
  "INVALID_GUEST_SESSION",
  "GUEST_SESSION_EXPIRED",
  "GUEST_SESSION_REVOKED",
  "ROOM_ACCESS_DENIED",
]);

export function useRoomSocket(options: UseRoomSocketOptions) {
  const {
    token,
    enabled,
    onState,
    onParticipantJoined,
    onParticipantLeft,
    onPresence,
    onError,
    onSessionInvalid,
  } = options;

  const socketRef = useRef<Socket | null>(null);
  const [status, setStatus] = useState<SocketConnectionStatus>("idle");
  const [lastError, setLastError] = useState<string | null>(null);

  const callbacksRef = useRef({
    onState,
    onParticipantJoined,
    onParticipantLeft,
    onPresence,
    onError,
    onSessionInvalid,
  });

  useEffect(() => {
    callbacksRef.current = {
      onState,
      onParticipantJoined,
      onParticipantLeft,
      onPresence,
      onError,
      onSessionInvalid,
    };
  }, [onState, onParticipantJoined, onParticipantLeft, onPresence, onError, onSessionInvalid]);

  useEffect(() => {
    if (!enabled || !token) {
      setStatus("idle");
      return;
    }

    setStatus("connecting");
    setLastError(null);

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setStatus("connected");
      setLastError(null);
    });

    socket.on("disconnect", () => {
      setStatus("disconnected");
    });

    socket.io.on("reconnect_attempt", () => {
      setStatus("reconnecting");
    });

    socket.on("connect_error", (err: Error & { data?: SocketErrorPayload }) => {
      const payload: SocketErrorPayload = err.data ?? {
        code: "SOCKET_CONNECT_ERROR",
        message: err.message || "Unable to connect to real-time room.",
      };
      setStatus("error");
      setLastError(payload.message);
      if (INVALID_SESSION_CODES.has(payload.code)) {
        socket.disconnect();
        callbacksRef.current.onSessionInvalid?.(payload);
      } else {
        callbacksRef.current.onError?.(payload);
      }
    });

    socket.on("room:state", (snapshot: RoomSnapshot) => {
      callbacksRef.current.onState(snapshot);
    });

    socket.on("room:participant-joined", (event: RoomParticipantJoinedEvent) => {
      callbacksRef.current.onParticipantJoined?.(event);
    });

    socket.on("room:participant-left", (event: RoomParticipantLeftEvent) => {
      callbacksRef.current.onParticipantLeft?.(event);
    });

    socket.on("room:presence", (event: RoomPresenceEvent) => {
      callbacksRef.current.onPresence?.(event);
    });

    socket.on("room:error", (payload: SocketErrorPayload) => {
      setLastError(payload.message);
      if (INVALID_SESSION_CODES.has(payload.code)) {
        callbacksRef.current.onSessionInvalid?.(payload);
      } else {
        callbacksRef.current.onError?.(payload);
      }
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, token]);

  const updatePreferences = useCallback(
    (payload: UpdatePreferencesRequest): Promise<SocketAck<RoomSnapshot>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          resolve({
            ok: false,
            error: { code: "SOCKET_DISCONNECTED", message: "Not connected to room server." },
          });
          return;
        }
        socket.emit("room:preference:update", payload, (ack: SocketAck<RoomSnapshot>) => {
          resolve(ack);
        });
      }),
    []
  );

  const vetoVenue = useCallback(
    (payload: VetoVenueRequest): Promise<SocketAck<RoomSnapshot>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          resolve({
            ok: false,
            error: { code: "SOCKET_DISCONNECTED", message: "Not connected to room server." },
          });
          return;
        }
        socket.emit("room:veto:create", payload, (ack: SocketAck<RoomSnapshot>) => {
          resolve(ack);
        });
      }),
    []
  );

  const leaveRoom = useCallback(
    (): Promise<SocketAck<RoomSnapshot>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          resolve({
            ok: false,
            error: { code: "SOCKET_DISCONNECTED", message: "Not connected to room server." },
          });
          return;
        }
        socket.emit("room:leave", {}, (ack: SocketAck<RoomSnapshot>) => {
          resolve(ack);
        });
      }),
    []
  );

  return {
    status,
    lastError,
    updatePreferences,
    vetoVenue,
    leaveRoom,
  };
}
