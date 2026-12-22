import type {
  GeospatialSolveResponse,
  RoomAuthResponse,
  RoomSnapshot,
  SocketAck,
  TravelTimeResult,
  Venue,
} from "@middleground/shared";
import { createServer, type Server as HttpServer } from "node:http";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { solveFairness } from "../src/fairness";
import { createRoomService } from "../src/services/rooms";
import { initSocket, type RoomBroadcaster } from "../src/sockets";

const VENUES: Venue[] = [
  {
    id: "v-balanced",
    name: "Balanced Cafe",
    lat: 13.02,
    lng: 77.6,
    category: "cafe",
    tags: ["coffee", "vegetarian", "quiet"],
    address: "Synthetic demo address",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "v-loud",
    name: "Loud Lounge",
    lat: 12.97,
    lng: 77.61,
    category: "restaurant",
    tags: ["loud", "outdoor"],
    address: "Synthetic demo address",
    priceLevel: 2,
    dataSource: "demo",
  },
];

function startFullStackServer() {
  let broadcaster: RoomBroadcaster | null = null;

  const mockDiscoverAndSolve = vi.fn(
    async (input: {
      participants: Array<{ id: string }>;
      vetoedIds: string[];
      strategy: "weighted_normalized" | "minimax" | "regret_lexicographic";
    }): Promise<GeospatialSolveResponse> => {
      const travelTimes: TravelTimeResult[] = [];
      for (const venue of VENUES) {
        for (const p of input.participants) {
          travelTimes.push({
            participantId: p.id,
            venueId: venue.id,
            durationMinutes: 25,
            distanceMeters: 8000,
            source: "demo",
            reachable: true,
          });
        }
      }
      const solution = solveFairness({
        participants: input.participants as never,
        venues: VENUES,
        travelTimes,
        vetoedIds: input.vetoedIds,
        strategy: input.strategy,
      });

      return {
        discovery: {
          venues: VENUES,
          travelTimes,
          failedRoutePairs: [],
          incompleteData: false,
          warnings: [],
          providerMetadata: {
            venueProvider: "overpass",
            routingProvider: "osrm",
            geocodingProvider: "nominatim",
            overpassAttribution: "test",
            osrmTransportMode: "driving",
            venueCacheHit: false,
            routingBatchCount: 1,
            routingFailedBatchCount: 0,
            searchRadiusMeters: 3000,
            searchAnchors: [{ lat: 12.97, lng: 77.6 }],
          },
          dataProvenance: {
            venueSources: ["demo"],
            travelTimeSources: ["demo"],
            discoveredVenueCount: VENUES.length,
            confirmedUnreachableCount: 0,
            failedRouteCount: 0,
          },
        },
        solution,
      };
    }
  );

  const service = createRoomService({ discoverAndSolve: mockDiscoverAndSolve });
  const app = createApp({ roomService: service, getBroadcaster: () => broadcaster });
  const httpServer: HttpServer = createServer(app);
  const socketLayer = initSocket(httpServer, ["*"], service);
  broadcaster = socketLayer.broadcaster;

  return new Promise<{ url: string; close: () => Promise<void> }>((resolve) => {
    httpServer.listen(0, "127.0.0.1", () => {
      const addr = httpServer.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: async () => {
          socketLayer.io.close();
          await new Promise<void>((done) => httpServer.close(() => done()));
        },
      });
    });
  });
}

function connectSocket(url: string, token: string): ClientSocket {
  return createClient(url, {
    auth: { token },
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
  });
}

describe("3-Client End-to-End Collaboration Journey (HTTP + Socket.IO)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it("synchronizes create, join x2, discover, preferences, veto rerank, and leave across 3 independent clients", async () => {
    const server = await startFullStackServer();
    cleanups.push(server.close);

    // 1. Aarav creates room via real HTTP endpoint
    const createRes = await fetch(`${server.url}/api/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Aarav", lat: 12.9784, lng: 77.6408, rawConstraint: "" }),
    });
    expect(createRes.status).toBe(201);
    const aarav = (await createRes.json()) as RoomAuthResponse;

    // 2. Maya & Rohan join via real HTTP endpoint using inviteCode
    const mayaRes = await fetch(`${server.url}/api/rooms/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inviteCode: aarav.session.inviteCode,
        name: "Maya",
        lat: 12.925,
        lng: 77.5938,
      }),
    });
    expect(mayaRes.status).toBe(201);
    const maya = (await mayaRes.json()) as RoomAuthResponse;

    const rohanRes = await fetch(`${server.url}/api/rooms/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inviteCode: aarav.session.inviteCode,
        name: "Rohan",
        lat: 13.1007,
        lng: 77.5963,
      }),
    });
    expect(rohanRes.status).toBe(201);
    const rohan = (await rohanRes.json()) as RoomAuthResponse;

    // 3. All 3 connect independent authenticated Socket.IO clients
    const sAarav = connectSocket(server.url, aarav.session.sessionToken);
    const sMaya = connectSocket(server.url, maya.session.sessionToken);
    const sRohan = connectSocket(server.url, rohan.session.sessionToken);
    cleanups.push(async () => {
      sAarav.close();
      sMaya.close();
      sRohan.close();
    });

    const [stA, stM, stR] = await Promise.all([
      new Promise<RoomSnapshot>((r) => sAarav.once("room:state", r)),
      new Promise<RoomSnapshot>((r) => sMaya.once("room:state", r)),
      new Promise<RoomSnapshot>((r) => sRohan.once("room:state", r)),
    ]);
    expect(stA.participants).toHaveLength(3);
    expect(stM.participants).toHaveLength(3);
    expect(stR.participants).toHaveLength(3);

    // 4. Aarav triggers discover-and-solve via HTTP -> all 3 receive ranked venues
    const discoverRes = await fetch(
      `${server.url}/api/rooms/${encodeURIComponent(aarav.room.id)}/discover-and-solve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aarav.session.sessionToken}`,
        },
        body: JSON.stringify({}),
      }
    );
    expect(discoverRes.status).toBe(200);
    const discovered = (await discoverRes.json()) as RoomSnapshot;
    expect(discovered.rankedVenues).toHaveLength(2);

    // 5. Maya updates preferences via Socket.IO -> propagates to Aarav & Rohan
    const aaravPrefState = new Promise<RoomSnapshot>((resolve) => {
      sAarav.once("room:state", resolve);
    });
    const prefAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      sMaya.emit(
        "room:preference:update",
        {
          rawConstraint: "Vegetarian, quiet, avoid loud",
          parsedConstraint: {
            dietary: ["vegetarian"],
            maxBudgetINR: 900,
            vibeAvoid: ["loud"],
            vibePrefer: ["quiet"],
            maxTravelMinutes: 35,
          },
        },
        resolve
      );
    });
    expect(prefAck.ok).toBe(true);
    const afterPref = await aaravPrefState;
    expect(afterPref.rankedVenues[0].venue.id).toBe("v-balanced");

    // 6. Rohan vetoes v-balanced via Socket.IO -> reranks to v-loud for everyone
    const mayaVetoState = new Promise<RoomSnapshot>((resolve) => {
      sMaya.once("room:state", resolve);
    });
    const vetoAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      sRohan.emit("room:veto:create", { venueId: "v-balanced", reason: "Visited yesterday" }, resolve);
    });
    expect(vetoAck.ok).toBe(true);
    const afterVeto = await mayaVetoState;
    expect(afterVeto.vetoedIds).toEqual(["v-balanced"]);
    expect(afterVeto.rankedVenues.map((v) => v.venue.id)).toEqual(["v-loud"]);

    // 7. Rohan leaves -> Aarav receives participant-left & Rohan's HTTP token is revoked
    const aaravLeft = new Promise<{ participantId: string }>((resolve) => {
      sAarav.once("room:participant-left", resolve);
    });
    const leaveAck = await new Promise<SocketAck<RoomSnapshot>>((resolve) => {
      sRohan.emit("room:leave", {}, resolve);
    });
    expect(leaveAck.ok).toBe(true);
    expect((await aaravLeft).participantId).toBe(rohan.session.participantId);

    const revokedHttp = await fetch(`${server.url}/api/rooms/${encodeURIComponent(aarav.room.id)}`, {
      headers: { Authorization: `Bearer ${rohan.session.sessionToken}` },
    });
    expect(revokedHttp.status).toBe(401);
  });
});
