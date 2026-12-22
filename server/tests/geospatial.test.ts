import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import {
  discoverGeospatialHandler,
  geocodeHandler,
} from "../src/controllers/geospatialController";
import {
  computeSearchAnchors,
  createGeospatialPipeline,
  createNominatimGeocoder,
  createOsrmRoutingService,
  createOverpassDiscoveryService,
  createProviderThrottle,
  TtlCache,
  type FetchLike,
} from "../src/services/geospatial";
import { BENGALURU_DEMO_PARTICIPANTS } from "./fixtures/bengaluruScenario";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const noThrottle = createProviderThrottle(0);

describe("Geospatial Cache", () => {
  it("caches values until TTL expires and deduplicates concurrent requests", async () => {
    let now = 1000;
    const cache = new TtlCache<string>(500, () => now);
    const fetcher = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return "value-1";
    });

    const [a, b] = await Promise.all([
      cache.getOrFetch("k", fetcher),
      cache.getOrFetch("k", fetcher),
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a.value).toBe("value-1");
    expect(b.value).toBe("value-1");
    expect(a.cached || b.cached).toBe(true);

    // Hit before expiry
    const hit = await cache.getOrFetch("k", fetcher);
    expect(hit.cached).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Expired
    now = 2000;
    const miss = await cache.getOrFetch("k", async () => "value-2");
    expect(miss).toEqual({ value: "value-2", cached: false });
  });
});

describe("Nominatim Geocoding Service", () => {
  it("sends identifying User-Agent, normalizes Bengaluru query, and caches repeated queries", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse([
        {
          osm_type: "relation",
          osm_id: 123,
          lat: "12.9784",
          lon: "77.6408",
          display_name: "Indiranagar, Bengaluru, Karnataka, India",
          type: "suburb",
          importance: 0.72,
          address: { suburb: "Indiranagar", city: "Bengaluru" },
        },
      ])
    );

    const service = createNominatimGeocoder({
      userAgent: "MiddleGround-Test/1.0",
      fetchImpl: fetchMock,
      throttle: noThrottle,
    });

    const first = await service.geocode({ query: "Indiranagar" });
    expect(first.status).toBe("ok");
    expect(first.cached).toBe(false);
    expect(first.result?.lat).toBeCloseTo(12.9784);
    expect(first.result?.lng).toBeCloseTo(77.6408);
    expect(first.result?.osmId).toBe("relation-123");

    const calledUrl = String(fetchMock.mock.calls[0][0]);
    const calledInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain("Bengaluru");
    expect((calledInit.headers as Record<string, string>)["User-Agent"]).toBe(
      "MiddleGround-Test/1.0"
    );

    const second = await service.geocode({ query: "  indiranagar  " });
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns ambiguous status instead of silently picking a close match", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse([
        { lat: "12.97", lon: "77.59", display_name: "MG Road A", importance: 0.6 },
        { lat: "12.98", lon: "77.60", display_name: "MG Road B", importance: 0.58 },
      ])
    );

    const service = createNominatimGeocoder({ fetchImpl: fetchMock, throttle: noThrottle });
    const result = await service.geocode({ query: "MG Road" });
    expect(result.status).toBe("ambiguous");
    expect(result.result).toBeNull();
    expect(result.candidates).toHaveLength(2);
  });

  it("returns not_found when no results match and supports manual coordinates", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => jsonResponse([]));
    const service = createNominatimGeocoder({ fetchImpl: fetchMock, throttle: noThrottle });

    const notFound = await service.geocode({ query: "NonexistentPlaceXYZ" });
    expect(notFound.status).toBe("not_found");

    const manual = await service.geocode({
      query: "Custom pin",
      manualLat: 12.9716,
      manualLng: 77.5946,
    });
    expect(manual.status).toBe("ok");
    expect(manual.result?.type).toBe("manual");
    expect(fetchMock).toHaveBeenCalledTimes(1); // Manual bypassed network
  });
});

describe("Overpass Venue Discovery Service", () => {
  it("computes multi-anchor search points, deduplicates results, preserves OSM IDs, and avoids invented metadata", async () => {
    const anchors = computeSearchAnchors(BENGALURU_DEMO_PARTICIPANTS);
    expect(anchors.length).toBeGreaterThanOrEqual(1);

    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse({
        elements: [
          {
            type: "node",
            id: 101,
            lat: 12.972,
            lon: 77.601,
            tags: {
              name: "OSM Cafe One",
              amenity: "cafe",
              cuisine: "coffee_shop",
              "diet:vegetarian": "yes",
              outdoor_seating: "yes",
              "addr:street": "Church Street",
              "addr:city": "Bengaluru",
            },
          },
          // Duplicate node
          {
            type: "node",
            id: 101,
            lat: 12.972,
            lon: 77.601,
            tags: { name: "OSM Cafe One", amenity: "cafe" },
          },
          // Way with center coordinate
          {
            type: "way",
            id: 202,
            center: { lat: 12.975, lon: 77.605 },
            tags: { name: "OSM Bistro", amenity: "restaurant" },
          },
          // Incomplete element missing name -> skipped safely
          {
            type: "node",
            id: 303,
            lat: 12.98,
            lon: 77.61,
            tags: { amenity: "cafe" },
          },
        ],
      })
    );

    const service = createOverpassDiscoveryService({ fetchImpl: fetchMock, throttle: noThrottle });
    const res = await service.discoverVenues({
      participants: BENGALURU_DEMO_PARTICIPANTS,
      searchRadiusMeters: 3000,
      categories: ["cafe", "restaurant"],
      maxVenues: 20,
    });

    expect(res.venues).toHaveLength(2);
    expect(res.venues.map((v) => v.id)).toEqual(["osm-node-101", "osm-way-202"]);
    expect(res.venues[0].priceLevel).toBeNull(); // Never fabricated
    expect(res.venues[0].tags).toContain("vegetarian");
    expect(res.venues[0].tags).toContain("outdoor");
    expect(res.venues[0].address).toBe("Church Street, Bengaluru");
    expect(res.venues[1].tags).toEqual([]); // Unknown tags stay empty
    expect(res.warnings.join(" ")).toMatch(/Skipped 1 incomplete/);
  });

  it("throws ProviderRequestError on malformed Overpass response", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => jsonResponse({ bad: true }));
    const service = createOverpassDiscoveryService({ fetchImpl: fetchMock, throttle: noThrottle });

    await expect(
      service.discoverVenues({
        participants: BENGALURU_DEMO_PARTICIPANTS,
        searchRadiusMeters: 2000,
        categories: ["cafe"],
        maxVenues: 10,
      })
    ).rejects.toThrow(/Malformed Overpass response/);
  });
});

describe("OSRM Routing Service", () => {
  it("uses lng,lat ordering, converts seconds to minutes, batches requests, and distinguishes unreachable vs failure", async () => {
    const participants = BENGALURU_DEMO_PARTICIPANTS.slice(0, 2);
    const venues = [
      { id: "v1", name: "V1", lat: 12.97, lng: 77.61, category: "cafe", tags: [], address: null, priceLevel: null, dataSource: "overpass" as const },
      { id: "v2", name: "V2", lat: 12.98, lng: 77.62, category: "cafe", tags: [], address: null, priceLevel: null, dataSource: "overpass" as const },
    ];

    const fetchMock = vi.fn<FetchLike>(async (url) => {
      const urlStr = String(url);
      // Verify OSRM lng,lat coordinate ordering
      expect(urlStr).toContain(`${participants[0].lng},${participants[0].lat}`);
      if (urlStr.includes("77.61,12.97")) {
        // Batch 1 succeeds: v1 reachable for p0 (600s -> 10m), unreachable (null) for p1
        return jsonResponse({
          code: "Ok",
          durations: [[600], [null]],
          distances: [[3500], [null]],
        });
      }
      // Batch 2 fails with HTTP 503 -> should be recorded as failedRoutePairs (unknown), NOT unreachable
      return jsonResponse({ message: "Service unavailable" }, 503);
    });

    const service = createOsrmRoutingService({
      fetchImpl: fetchMock,
      throttle: noThrottle,
      destinationsPerBatch: 1,
    });

    const result = await service.calculateTravelTimes({
      participants,
      venues,
      transportMode: "driving",
    });

    expect(result.batchCount).toBe(2);
    expect(result.failedBatchCount).toBe(1);
    expect(result.travelTimes).toHaveLength(2);
    expect(result.travelTimes[0]).toEqual({
      participantId: participants[0].id,
      venueId: "v1",
      durationMinutes: 10,
      distanceMeters: 3500,
      source: "osrm",
      reachable: true,
    });
    expect(result.travelTimes[1]).toEqual({
      participantId: participants[1].id,
      venueId: "v1",
      durationMinutes: null,
      distanceMeters: null,
      source: "osrm",
      reachable: false,
    });
    expect(result.failedRoutePairs).toHaveLength(2);
    expect(result.failedRoutePairs.every((f) => f.venueId === "v2")).toBe(true);
  });
});

describe("Geospatial Pipeline & Solver Integration", () => {
  it("orchestrates discovery -> routing -> solveFairness cleanly", async () => {
    const overpassFetch = vi.fn<FetchLike>(async () =>
      jsonResponse({
        elements: [
          { type: "node", id: 1, lat: 12.98, lon: 77.61, tags: { name: "Pipe Cafe", amenity: "cafe" } },
        ],
      })
    );
    const osrmFetch = vi.fn<FetchLike>(async () =>
      jsonResponse({
        code: "Ok",
        durations: [[1200], [1500], [1800]],
        distances: [[5000], [6000], [7500]],
      })
    );

    const pipeline = createGeospatialPipeline({
      overpass: { fetchImpl: overpassFetch, throttle: noThrottle },
      osrm: { fetchImpl: osrmFetch, throttle: noThrottle },
    });

    const { discovery, solution } = await pipeline.discoverAndSolve({
      participants: BENGALURU_DEMO_PARTICIPANTS,
      searchRadiusMeters: 3000,
      categories: ["cafe"],
      transportMode: "driving",
      maxVenues: 10,
    });

    expect(discovery.incompleteData).toBe(false);
    expect(discovery.venues).toHaveLength(1);
    expect(solution.rankedVenues).toHaveLength(1);
    expect(solution.rankedVenues[0].averageTravelMinutes).toBe(25);
    expect(solution.rankedVenues[0].travelTimeGap).toBe(10);
  });

  it("validates geospatial controller inputs with Zod", async () => {
    const next = vi.fn();
    await geocodeHandler(
      { body: { query: "a" } } as Request,
      { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response,
      next as NextFunction
    );
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].statusCode).toBe(400);

    const next2 = vi.fn();
    await discoverGeospatialHandler(
      { body: { participants: [], searchRadiusMeters: 50000 } } as Request,
      { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response,
      next2 as NextFunction
    );
    expect(next2).toHaveBeenCalledTimes(1);
    expect(next2.mock.calls[0][0].statusCode).toBe(400);
  });
});
