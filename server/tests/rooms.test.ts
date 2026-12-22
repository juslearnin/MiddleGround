import {
  CreateRoomRequestSchema,
  RoomSnapshotSchema,
  UpdatePreferencesRequestSchema,
  type GeospatialSolveResponse,
  type TravelTimeResult,
  type Venue,
} from "@middleground/shared";
import { describe, expect, it, vi } from "vitest";
import { solveFairness } from "../src/fairness";
import { ProviderRequestError } from "../src/services/geospatial";
import { createRoomService, hashSessionToken } from "../src/services/rooms";

function buildMockDiscovery(venues: Venue[], timesByVenueId: Record<string, number[]>) {
  return vi.fn(
    async (input: {
      participants: Array<{ id: string }>;
      vetoedIds: string[];
      strategy: "weighted_normalized" | "minimax" | "regret_lexicographic";
    }): Promise<GeospatialSolveResponse> => {
      const travelTimes: TravelTimeResult[] = [];
      for (const venue of venues) {
        const durations = timesByVenueId[venue.id] ?? [];
        input.participants.forEach((participant, idx) => {
          travelTimes.push({
            participantId: participant.id,
            venueId: venue.id,
            durationMinutes: durations[idx] ?? 20,
            distanceMeters: (durations[idx] ?? 20) * 350,
            source: "osrm",
            reachable: true,
          });
        });
      }

      const solution = solveFairness({
        participants: input.participants as never,
        venues,
        travelTimes,
        vetoedIds: input.vetoedIds,
        strategy: input.strategy,
      });

      return {
        discovery: {
          venues,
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
            venueSources: ["overpass"],
            travelTimeSources: ["osrm"],
            discoveredVenueCount: venues.length,
            confirmedUnreachableCount: 0,
            failedRouteCount: 0,
          },
        },
        solution,
      };
    }
  );
}

const TEST_VENUES: Venue[] = [
  {
    id: "v-balanced",
    name: "Balanced Cafe",
    lat: 12.98,
    lng: 77.6,
    category: "cafe",
    tags: ["coffee", "quiet", "vegetarian"],
    address: null,
    priceLevel: 2,
    dataSource: "overpass",
  },
  {
    id: "v-loud",
    name: "Loud Spot",
    lat: 12.97,
    lng: 77.61,
    category: "restaurant",
    tags: ["loud", "outdoor"],
    address: null,
    priceLevel: 2,
    dataSource: "overpass",
  },
];

describe("Guest Sessions & Room Service (Batch 4)", () => {
  it("stores only hashed session tokens and validates lifecycle (valid, invalid, expired, revoked, wrong room)", async () => {
    let clock = 1_000_000;
    const service = createRoomService({ sessionTtlMs: 10_000, now: () => clock });

    const createdA = service.createRoom({
      name: "Alice",
      lat: 12.9784,
      lng: 77.6408,
      rawConstraint: "",
    });
    const createdB = service.createRoom({
      name: "Mallory",
      lat: 12.925,
      lng: 77.5938,
      rawConstraint: "",
    });

    // Invite codes are unique
    expect(createdA.session.inviteCode).not.toBe(createdB.session.inviteCode);
    expect(createdA.room.version).toBe(1);
    expect(RoomSnapshotSchema.safeParse(createdA.room).success).toBe(true);

    // Raw session token is NOT stored; SHA-256 hash IS stored
    const stored = service.getStoredSessionForTesting(createdA.session.sessionToken)!;
    expect(stored.tokenHash).toBe(hashSessionToken(createdA.session.sessionToken));
    expect(stored.tokenHash).not.toBe(createdA.session.sessionToken);

    // Credentials and invite codes never appear in snapshots
    const serializedSnapshot = JSON.stringify(createdA.room);
    expect(serializedSnapshot).not.toContain(createdA.session.sessionToken);
    expect(serializedSnapshot).not.toContain(stored.tokenHash);
    expect(serializedSnapshot).not.toContain(createdA.session.inviteCode);

    // Valid token accepted for its own room
    const verified = service.authenticateToken(createdA.session.sessionToken, createdA.room.id);
    expect(verified.participantId).toBe(createdA.session.participantId);

    // Valid token rejected for ANOTHER room
    expect(() =>
      service.authenticateToken(createdA.session.sessionToken, createdB.room.id)
    ).toThrow(/not authorized for this room/);

    // Invalid token rejected
    expect(() => service.authenticateToken("totally-fake-token")).toThrow(/Invalid guest session/);

    // Expired token rejected
    clock += 20_000;
    expect(() => service.authenticateToken(createdA.session.sessionToken)).toThrow(/expired/);

    // Revoked token rejected
    clock = 1_000_000;
    const bobJoin = await service.joinRoom({
      inviteCode: createdA.session.inviteCode,
      name: "Bob",
      lat: 12.925,
      lng: 77.5938,
      rawConstraint: "",
    });
    const bobSession = service.authenticateToken(bobJoin.session.sessionToken);
    await service.leaveRoom(bobSession);
    expect(() => service.authenticateToken(bobJoin.session.sessionToken)).toThrow(/revoked/);
  });

  it("rejects invalid invite codes and generates server-side participant IDs", async () => {
    const service = createRoomService();
    const created = service.createRoom({ name: "Alice", lat: 12.97, lng: 77.6 });

    await expect(
      service.joinRoom({ inviteCode: "NOPE9999", name: "Eve", lat: 12.97, lng: 77.6 })
    ).rejects.toThrow(/Invalid room invite code/);

    const joined = await service.joinRoom({
      inviteCode: created.session.inviteCode,
      name: "Bob",
      lat: 12.92,
      lng: 77.59,
    });
    expect(joined.session.participantId).not.toBe(created.session.participantId);
    expect(joined.room.version).toBe(2);
    expect(joined.room.participants).toHaveLength(2);
  });

  it("reranks live on preference updates and idempotent vetoes, and marks stale when a new participant joins", async () => {
    const discoverMock = buildMockDiscovery(TEST_VENUES, {
      "v-balanced": [20, 20],
      "v-loud": [20, 20],
    });
    const service = createRoomService({ discoverAndSolve: discoverMock });

    const created = service.createRoom({ name: "Alice", lat: 12.97, lng: 77.64 });
    const joined = await service.joinRoom({
      inviteCode: created.session.inviteCode,
      name: "Bob",
      lat: 12.92,
      lng: 77.59,
    });

    const aliceSession = service.authenticateToken(created.session.sessionToken);
    const bobSession = service.authenticateToken(joined.session.sessionToken);

    const solved = await service.discoverAndSolveForRoom(aliceSession, {});
    expect(solved.stale).toBe(false);
    expect(solved.rankedVenues).toHaveLength(2);

    // Preference update triggers live rerank using existing solver
    const afterPref = await service.updatePreferences(bobSession, {
      rawConstraint: "Avoid loud places, prefer quiet vegetarian cafes",
      parsedConstraint: {
        dietary: ["vegetarian"],
        maxBudgetINR: 900,
        vibeAvoid: ["loud"],
        vibePrefer: ["quiet"],
        maxTravelMinutes: 35,
      },
    });
    expect(afterPref.version).toBeGreaterThan(solved.version);
    expect(afterPref.rankedVenues[0].venue.id).toBe("v-balanced");

    // Veto excludes venue and reranks
    const veto1 = await service.vetoVenue(aliceSession, {
      venueId: "v-balanced",
      reason: "Too crowded today",
    });
    expect(veto1.added).toBe(true);
    expect(veto1.room.vetoedIds).toEqual(["v-balanced"]);
    expect(veto1.room.rankedVenues.map((v) => v.venue.id)).toEqual(["v-loud"]);

    // Repeated veto is idempotent (version does NOT increment)
    const veto2 = await service.vetoVenue(bobSession, { venueId: "v-balanced" });
    expect(veto2.added).toBe(false);
    expect(veto2.room.version).toBe(veto1.room.version);

    // New participant joining after discovery marks room stale (no fabricated travel times!)
    const carolJoin = await service.joinRoom({
      inviteCode: created.session.inviteCode,
      name: "Carol",
      lat: 13.1,
      lng: 77.59,
    });
    expect(carolJoin.room.stale).toBe(true);
    expect(carolJoin.room.staleReason).toMatch(/new participant joined/i);
  });

  it("preserves previous valid state on failed discovery and discards stale concurrent results", async () => {
    let resolveSlowDiscovery: ((value: GeospatialSolveResponse) => void) | null = null;
    const baseMock = buildMockDiscovery(TEST_VENUES, { "v-balanced": [20], "v-loud": [25] });

    const service = createRoomService({
      discoverAndSolve: async (input) => {
        if (input.searchRadiusMeters === 5555) {
          throw new ProviderRequestError("overpass", "Simulated outage", { statusCode: 503 });
        }
        if (input.searchRadiusMeters === 7777) {
          const result = await baseMock(input);
          return new Promise<GeospatialSolveResponse>((resolve) => {
            resolveSlowDiscovery = resolve;
            void result;
            setTimeout(() => resolve(result), 60);
          });
        }
        return baseMock(input);
      },
    });

    const created = service.createRoom({ name: "Alice", lat: 12.97, lng: 77.6 });
    const session = service.authenticateToken(created.session.sessionToken);

    const good = await service.discoverAndSolveForRoom(session, { searchRadiusMeters: 3000 });
    expect(good.rankedVenues).toHaveLength(2);

    // Failed discovery must preserve previous valid ranked venues
    await expect(
      service.discoverAndSolveForRoom(session, { searchRadiusMeters: 5555 })
    ).rejects.toThrow(/Simulated outage/);
    const afterFailure = service.getRoomSnapshot(session);
    expect(afterFailure.rankedVenues).toHaveLength(2);
    expect(afterFailure.status).toBe("idle");

    // Concurrent mutation during in-flight discovery discards stale result
    const slowPromise = service.discoverAndSolveForRoom(session, { searchRadiusMeters: 7777 });
    await new Promise((r) => setTimeout(r, 10));
    await service.updatePreferences(session, {
      rawConstraint: "Changed mid-flight",
      parsedConstraint: null,
    });
    void resolveSlowDiscovery;
    await expect(slowPromise).rejects.toThrow(/Discarded stale result/);
  });

  it("rejects client-supplied identity/privilege fields and oversized strings via strict Zod schemas", () => {
    expect(
      CreateRoomRequestSchema.safeParse({
        name: "Alice",
        lat: 12.97,
        lng: 77.6,
        participantId: "admin-1",
      }).success
    ).toBe(false);

    expect(
      UpdatePreferencesRequestSchema.safeParse({
        rawConstraint: "x".repeat(501),
        parsedConstraint: null,
      }).success
    ).toBe(false);

    expect(
      UpdatePreferencesRequestSchema.safeParse({
        rawConstraint: "quiet",
        parsedConstraint: null,
        role: "organizer",
      }).success
    ).toBe(false);
  });
});
