import type {
  RoomPresenceEvent,
  RoomSnapshot,
  SocketAck,
} from "@middleground/shared";
import { createServer, type Server as HttpServer } from "node:http";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { createRoomService } from "../src/services/rooms";
import { initSocket } from "../src/sockets";

function startTestServer(options?: { sessionTtlMs?: number; now?: () => number }) {
  const service = createRoomService(options);
  const httpServer = createServer();
  const { io } = initSocket(httpServer, ["*"], service);

  return new Promise<{
    url: string;
    service: typeof service;
    httpServer: HttpServer;
    close: () => Promise<void>;
  }>((resolve) => {
    httpServer.listen(0, "127.0.0.1", () => {
      const addr = httpServer.address() as { port: number };
      const url = `http://127.0.0.1:${addr.port}`;
      resolve({
        url,
        service,
        httpServer,
        close: async () => {
          io.close();
          await new Promise<void>((done) => httpServer.close(() => done()));
        },
      });
    });
  });
}

function connectClient(url: string, token?: string): ClientSocket {
  return createClient(url, {
    auth: token ? { token } : undefined,
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
  });
}

describe("Socket.IO Real-Time Collaboration Integration", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it("rejects unauthenticated and invalid connections", async () => {
    const server = await startTestServer();
    cleanups.push(server.close);

    const noTokenClient = connectClient(server.url);
    cleanups.push(async () => {
      noTokenClient.close();
    });

    const err1 = await new Promise<Error>((resolve) => {
      noTokenClient.once("connect_error", resolve);
    });
    expect(err1.message).toMatch(/Missing guest session token/i);

    const badTokenClient = connectClient(server.url, "bad-token-123");
    cleanups.push(async () => {
      badTokenClient.close();
    });

    const err2 = await new Promise<Error>((resolve) => {
      badTokenClient.once("connect_error", resolve);
    });
    expect(err2.message).toMatch(/Invalid guest session token/i);
  });

  it("authenticates, broadcasts presence, reconnects cleanly, updates preferences, and revokes on room:leave", async () => {
    const server = await startTestServer();
    cleanups.push(server.close);

    const alice = server.service.createRoom({ name: "Alice", lat: 12.9784, lng: 77.6408 });
    const bob = await server.service.joinRoom({
      inviteCode: alice.session.inviteCode,
      name: "Bob",
      lat: 12.925,
      lng: 77.5938,
    });

    const aliceSocket = connectClient(server.url, alice.session.sessionToken);
    cleanups.push(async () => {
      aliceSocket.close();
    });

    const aliceInitialState = await new Promise<RoomSnapshot>((resolve) => {
      aliceSocket.once("room:state", resolve);
    });
    expect(aliceInitialState.id).toBe(alice.room.id);
    expect(aliceInitialState.participants).toHaveLength(2);

    // Bob connects -> Alice receives presence update
    const bobOnlinePromise = new Promise<RoomPresenceEvent>((resolve) => {
      aliceSocket.once("room:presence", resolve);
    });
    const bobSocket = connectClient(server.url, bob.session.sessionToken);
    await new Promise<RoomSnapshot>((resolve) => {
      bobSocket.once("room:state", resolve);
    });
    const bobOnlineEvent = await bobOnlinePromise;
    expect(
      bobOnlineEvent.presence.find((p) => p.participantId === bob.session.participantId)?.connected
    ).toBe(true);

    // Bob updates preferences via Socket.IO -> ack + Alice receives authoritative room:state
    const stateAfterPrefPromise = new Promise<RoomSnapshot>((resolve) => {
      aliceSocket.once("room:state", resolve);
    });
    const prefAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobSocket.emit(
        "room:preference:update",
        {
          rawConstraint: "Quiet cafe under ₹800",
          parsedConstraint: {
            dietary: [],
            maxBudgetINR: 800,
            vibeAvoid: ["loud"],
            vibePrefer: ["quiet"],
            maxTravelMinutes: 35,
          },
        },
        resolve
      );
    });
    expect(prefAck.ok).toBe(true);
    const stateAfterPref = await stateAfterPrefPromise;
    const bobInState = stateAfterPref.participants.find(
      (p) => p.id === bob.session.participantId
    )!;
    expect(bobInState.rawConstraint).toBe("Quiet cafe under ₹800");

    // Transient disconnect keeps participant and allows reconnection with same token
    bobSocket.disconnect();
    await new Promise((r) => setTimeout(r, 40));

    const bobReconnect = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      bobReconnect.close();
    });
    const reconnectedState = await new Promise<RoomSnapshot>((resolve) => {
      bobReconnect.once("room:state", resolve);
    });
    expect(reconnectedState.participants).toHaveLength(2); // No duplicate participant

    // Explicit room:leave revokes session token
    const leaveAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobReconnect.emit("room:leave", {}, resolve);
    });
    expect(leaveAck.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 30));

    const bobAfterRevoke = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      bobAfterRevoke.close();
    });
    const revokeErr = await new Promise<Error>((resolve) => {
      bobAfterRevoke.once("connect_error", resolve);
    });
    expect(revokeErr.message).toMatch(/revoked/i);
  });

  it("revokes all active sockets for a departing participant and never resurrects presence on delayed disconnect", async () => {
    const server = await startTestServer();
    cleanups.push(server.close);

    const alice = server.service.createRoom({ name: "Alice", lat: 12.9784, lng: 77.6408 });
    const bob = await server.service.joinRoom({
      inviteCode: alice.session.inviteCode,
      name: "Bob",
      lat: 12.925,
      lng: 77.5938,
    });

    const aliceSocket = connectClient(server.url, alice.session.sessionToken);
    const bobSocket1 = connectClient(server.url, bob.session.sessionToken);
    const bobSocket2 = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      aliceSocket.close();
      bobSocket1.close();
      bobSocket2.close();
    });

    await Promise.all([
      new Promise<RoomSnapshot>((resolve) => aliceSocket.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket1.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket2.once("room:state", resolve)),
    ]);

    const bob1Disconnected = new Promise<string>((resolve) => {
      bobSocket1.once("disconnect", resolve);
    });
    const bob2Disconnected = new Promise<string>((resolve) => {
      bobSocket2.once("disconnect", resolve);
    });

    const aliceLeftEvent = new Promise<{ participantId: string; version: number }>((resolve) => {
      aliceSocket.once("room:participant-left", resolve);
    });

    let bob2ReceivedPostLeaveBroadcast = false;
    bobSocket2.on("room:state", (snapshot: RoomSnapshot) => {
      if (!snapshot.participants.some((p) => p.id === bob.session.participantId)) {
        bob2ReceivedPostLeaveBroadcast = true;
      }
    });

    // Bob leaves through bobSocket1 only.
    const leaveAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobSocket1.emit("room:leave", {}, resolve);
    });
    expect(leaveAck.ok).toBe(true);

    const [reason1, reason2, leftPayload] = await Promise.all([
      bob1Disconnected,
      bob2Disconnected,
      aliceLeftEvent,
    ]);
    expect(reason1).toBeTruthy();
    expect(reason2).toBeTruthy();
    expect(leftPayload.participantId).toBe(bob.session.participantId);
    expect(bob2ReceivedPostLeaveBroadcast).toBe(false);

    // Wait for any disconnect callbacks to flush.
    await new Promise((r) => setTimeout(r, 60));

    // Alice MUST remain connected and continue receiving room updates.
    expect(aliceSocket.connected).toBe(true);
    const aliceSession = server.service.authenticateToken(alice.session.sessionToken);
    const afterLeave = server.service.getRoomSnapshot(aliceSession);
    expect(afterLeave.participants.map((p) => p.id)).toEqual([alice.session.participantId]);
    expect(afterLeave.presence.some((p) => p.participantId === bob.session.participantId)).toBe(
      false
    );

    // Simulate a delayed disconnect callback after explicit leave:
    // must return null, must NOT recreate presence, and must NOT increment room version.
    const versionBeforeDelayedDisconnect = afterLeave.version;
    const delayedResult = await server.service.setPresence(
      {
        tokenHash: "revoked-hash",
        roomId: bob.room.id,
        participantId: bob.session.participantId,
        expiresAt: bob.session.expiresAt,
      },
      false
    );
    expect(delayedResult).toBeNull();

    const afterDelayed = server.service.getRoomSnapshot(aliceSession);
    expect(afterDelayed.version).toBe(versionBeforeDelayedDisconnect);
    expect(afterDelayed.presence.some((p) => p.participantId === bob.session.participantId)).toBe(
      false
    );

    // Alice can still mutate room state and receive the authoritative broadcast.
    const alicePrefAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      aliceSocket.emit(
        "room:preference:update",
        {
          rawConstraint: "Quiet coffee",
          parsedConstraint: null,
        },
        resolve
      );
    });
    expect(alicePrefAck.ok).toBe(true);

    // Revoked token cannot establish a new Socket.IO connection.
    const bobRetry = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      bobRetry.close();
    });
    const retryErr = await new Promise<Error>((resolve) => {
      bobRetry.once("connect_error", resolve);
    });
    expect(retryErr.message).toMatch(/revoked/i);
  });

  it("rejects preference update, veto, and leave from already-connected expired sockets", async () => {
    let clock = 1_000_000;
    const server = await startTestServer({
      sessionTtlMs: 60_000,
      now: () => clock,
    });
    cleanups.push(server.close);

    const alice = server.service.createRoom({ name: "Alice", lat: 12.9784, lng: 77.6408 });
    const bob = await server.service.joinRoom({
      inviteCode: alice.session.inviteCode,
      name: "Bob",
      lat: 12.925,
      lng: 77.5938,
    });

    const aliceSocket = connectClient(server.url, alice.session.sessionToken);
    const bobSocket1 = connectClient(server.url, bob.session.sessionToken);
    const bobSocket2 = connectClient(server.url, bob.session.sessionToken);
    const bobSocket3 = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      aliceSocket.close();
      bobSocket1.close();
      bobSocket2.close();
      bobSocket3.close();
    });

    await Promise.all([
      new Promise<RoomSnapshot>((resolve) => aliceSocket.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket1.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket2.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket3.once("room:state", resolve)),
    ]);

    const aliceSession = server.service.authenticateToken(alice.session.sessionToken);
    const versionBeforeExpiry = server.service.getRoomSnapshot(aliceSession).version;

    // Advance the controllable clock past expiry while sockets are still open.
    clock += 120_000;

    // 1. Expired socket cannot update preferences
    const prefAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobSocket1.emit(
        "room:preference:update",
        { rawConstraint: "Should fail", parsedConstraint: null },
        resolve
      );
    });
    expect(prefAck.ok).toBe(false);
    if (!prefAck.ok) expect(prefAck.error.code).toBe("GUEST_SESSION_EXPIRED");

    // 2. Expired socket cannot create a veto
    const vetoAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobSocket2.emit("room:veto:create", { venueId: "some-venue" }, resolve);
    });
    expect(vetoAck.ok).toBe(false);
    if (!vetoAck.ok) expect(vetoAck.error.code).toBe("GUEST_SESSION_EXPIRED");

    // 3. Expired socket cannot execute authenticated leave mutation
    const leaveAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      bobSocket3.emit("room:leave", {}, resolve);
    });
    expect(leaveAck.ok).toBe(false);
    if (!leaveAck.ok) expect(leaveAck.error.code).toBe("GUEST_SESSION_EXPIRED");

    // Reconnecting with an expired guest token is rejected
    const expiredReconnect = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      expiredReconnect.close();
    });
    const expiredErr = await new Promise<Error>((resolve) => {
      expiredReconnect.once("connect_error", resolve);
    });
    expect(expiredErr.message).toMatch(/expired/i);

    // No preference/veto/leave state mutated when clock is rewound for inspection.
    clock = 1_000_000;
    const afterFailed = server.service.getRoomSnapshot(
      server.service.authenticateToken(alice.session.sessionToken)
    );
    expect(afterFailed.participants.find((p) => p.id === bob.session.participantId)?.rawConstraint).toBe(
      ""
    );
    expect(afterFailed.vetoedIds).toEqual([]);
    expect(afterFailed.version).toBeGreaterThanOrEqual(versionBeforeExpiry);
  });

  it("automatically disconnects all sockets when server expiry timer elapses and stops broadcasts", async () => {
    const server = await startTestServer({ sessionTtlMs: 220 });
    cleanups.push(server.close);

    const alice = server.service.createRoom({ name: "Alice", lat: 12.9784, lng: 77.6408 });
    const bob = await server.service.joinRoom({
      inviteCode: alice.session.inviteCode,
      name: "Bob",
      lat: 12.925,
      lng: 77.5938,
    });

    const bobSocket1 = connectClient(server.url, bob.session.sessionToken);
    const bobSocket2 = connectClient(server.url, bob.session.sessionToken);
    cleanups.push(async () => {
      bobSocket1.close();
      bobSocket2.close();
    });

    await Promise.all([
      new Promise<RoomSnapshot>((resolve) => bobSocket1.once("room:state", resolve)),
      new Promise<RoomSnapshot>((resolve) => bobSocket2.once("room:state", resolve)),
    ]);

    const bob1Err = new Promise<{ code: string }>((resolve) => {
      bobSocket1.once("room:error", resolve);
    });
    const bob2Err = new Promise<{ code: string }>((resolve) => {
      bobSocket2.once("room:error", resolve);
    });
    const bob1Disconnect = new Promise<string>((resolve) => {
      bobSocket1.once("disconnect", resolve);
    });
    const bob2Disconnect = new Promise<string>((resolve) => {
      bobSocket2.once("disconnect", resolve);
    });

    const [err1, err2, d1, d2] = await Promise.all([
      bob1Err,
      bob2Err,
      bob1Disconnect,
      bob2Disconnect,
    ]);
    expect(err1.code).toBe("GUEST_SESSION_EXPIRED");
    expect(err2.code).toBe("GUEST_SESSION_EXPIRED");
    expect(d1).toBeTruthy();
    expect(d2).toBeTruthy();
    expect(bobSocket1.connected).toBe(false);
    expect(bobSocket2.connected).toBe(false);
  });
});
