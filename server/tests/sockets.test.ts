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

function startTestServer() {
  const service = createRoomService();
  const httpServer = createServer();
  const { io, broadcaster } = initSocket(httpServer, ["*"], service);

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
});
