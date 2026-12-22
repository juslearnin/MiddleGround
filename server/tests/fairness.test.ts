import {
  FairnessSolveRequestSchema,
  FairnessSolveResponseSchema,
  type Participant,
  type TravelTimeResult,
  type Venue,
} from "@middleground/shared";
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { solveFairnessHandler } from "../src/controllers/fairnessController";
import {
  applyVeto,
  evaluateVenuePreferences,
  reoptimizeAfterVeto,
  solveFairness,
} from "../src/fairness";
import {
  BENGALURU_DEMO_PARTICIPANTS,
  BENGALURU_SYNTHETIC_TRAVEL_TIMES,
  BENGALURU_SYNTHETIC_VENUES,
} from "./fixtures/bengaluruScenario";

describe("MiddleGround Fairness Engine (Batch 2)", () => {
  it("demonstrates why lowest average / midpoint can produce an unfair outcome in Bengaluru demo", () => {
    const result = solveFairness({
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES,
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    });

    expect(FairnessSolveResponseSchema.safeParse(result).success).toBe(true);
    expect(result.metadata.eligibleVenueCount).toBe(3);
    expect(result.eliminatedVenues.map((v) => v.venue.id)).toEqual(["syn-koramangala-loud"]);

    const balanced = result.rankedVenues.find((v) => v.venue.id === "syn-hebbal-balanced")!;
    const midpoint = result.rankedVenues.find((v) => v.venue.id === "syn-mg-road-midpoint")!;
    const unverified = result.rankedVenues.find((v) => v.venue.id === "syn-unknown-metadata")!;

    // Naive midpoint has slightly lower average (27m vs 28m) but severe unfairness (49m max, 35m gap).
    expect(midpoint.averageTravelMinutes).toBe(27);
    expect(midpoint.maximumTravelMinutes).toBe(49);
    expect(midpoint.minimumTravelMinutes).toBe(14);
    expect(midpoint.travelTimeGap).toBe(35);

    expect(balanced.averageTravelMinutes).toBe(28);
    expect(balanced.maximumTravelMinutes).toBe(31);
    expect(balanced.minimumTravelMinutes).toBe(25);
    expect(balanced.travelTimeGap).toBe(6);

    // Balanced venue wins #1 over both the unfair midpoint and the unverified duplicate.
    expect(result.rankedVenues[0].venue.id).toBe("syn-hebbal-balanced");
    expect(balanced.fairnessScore!).toBeGreaterThan(unverified.fairnessScore!);
    expect(unverified.fairnessScore!).toBeGreaterThan(midpoint.fairnessScore!);
    expect(unverified.dataProvenance.unknownPreferenceChecks).toBeGreaterThan(0);
  });

  it("computes deterministic individual regret across eligible candidates", () => {
    const result = solveFairness({
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES.slice(0, 2),
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    });

    const balanced = result.rankedVenues.find((v) => v.venue.id === "syn-hebbal-balanced")!;
    // Best eligible times: Indiranagar=14, Jayanagar=18, Yelahanka=25
    // At syn-hebbal-balanced (28, 31, 25): regrets = (14, 13, 0) -> max 14, avg 9
    expect(balanced.maxRegretMinutes).toBe(14);
    expect(balanced.averageRegretMinutes).toBe(9);

    const indiranagarBreakdown = balanced.travelTimeBreakdown.find(
      (b) => b.participantId === "p-indiranagar"
    )!;
    expect(indiranagarBreakdown.regretMinutes).toBe(14);
  });

  it("produces stable rankings across repeated runs", () => {
    const input = {
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES,
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    };

    const run1 = solveFairness(input);
    const run2 = solveFairness(input);
    expect(run1.rankedVenues.map((v) => [v.venue.id, v.optimizationCost, v.fairnessScore])).toEqual(
      run2.rankedVenues.map((v) => [v.venue.id, v.optimizationCost, v.fairnessScore])
    );
  });

  it("supports minimax and regret_lexicographic strategies", () => {
    const base = {
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES.slice(0, 2),
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    };

    const minimax = solveFairness({ ...base, strategy: "minimax" });
    expect(minimax.strategy).toBe("minimax");
    expect(minimax.rankedVenues[0].venue.id).toBe("syn-hebbal-balanced");

    const regret = solveFairness({ ...base, strategy: "regret_lexicographic" });
    expect(regret.strategy).toBe("regret_lexicographic");
    expect(regret.rankedVenues).toHaveLength(2);
  });

  it("treats unknown venue metadata as unknown rather than a violation", () => {
    const venue: Venue = {
      id: "v-unknown",
      name: "Unknown Cafe",
      lat: 12.97,
      lng: 77.6,
      category: "cafe",
      tags: [],
      address: null,
      priceLevel: null,
      dataSource: "demo",
    };

    const evaluation = evaluateVenuePreferences(
      venue,
      [BENGALURU_DEMO_PARTICIPANTS[0]],
      new Map([["p-indiranagar", 20]])
    );

    expect(evaluation.hasHardViolation).toBe(false);
    expect(evaluation.breakdown.hardConstraintViolations).toHaveLength(0);
    expect(evaluation.breakdown.unknownMetadataCount).toBeGreaterThan(0);
    expect(evaluation.breakdown.uncertaintyPenalty).toBeGreaterThan(0);
  });

  it("applies the 35-minute travel limit as a soft penalty, not elimination", () => {
    const evaluation = evaluateVenuePreferences(
      BENGALURU_SYNTHETIC_VENUES[0],
      [BENGALURU_DEMO_PARTICIPANTS[2]],
      new Map([["p-yelahanka", 49]])
    );

    expect(evaluation.hasHardViolation).toBe(false);
    expect(evaluation.breakdown.maxTravelPenalty).toBeGreaterThan(0);
    expect(evaluation.breakdown.softPreferenceNotes.join(" ")).toMatch(/preferred 35m/);
  });

  it("handles missing travel times and unreachable venues without treating them as zero", () => {
    const participants: Participant[] = BENGALURU_DEMO_PARTICIPANTS.slice(0, 2);
    const venues: Venue[] = [
      { id: "v-ok", name: "Reachable", lat: 12.96, lng: 77.61, category: "cafe", tags: ["coffee"], address: null, priceLevel: 2, dataSource: "demo" },
      { id: "v-missing", name: "Missing Entry", lat: 12.96, lng: 77.61, category: "cafe", tags: ["coffee"], address: null, priceLevel: 2, dataSource: "demo" },
      { id: "v-unreach", name: "Unreachable", lat: 12.96, lng: 77.61, category: "cafe", tags: ["coffee"], address: null, priceLevel: 2, dataSource: "demo" },
    ];
    const travelTimes: TravelTimeResult[] = [
      { participantId: "p-indiranagar", venueId: "v-ok", durationMinutes: 20, distanceMeters: 5000, source: "demo", reachable: true },
      { participantId: "p-jayanagar", venueId: "v-ok", durationMinutes: 22, distanceMeters: 5500, source: "demo", reachable: true },
      { participantId: "p-indiranagar", venueId: "v-missing", durationMinutes: 10, distanceMeters: 2000, source: "demo", reachable: true },
      { participantId: "p-indiranagar", venueId: "v-unreach", durationMinutes: 15, distanceMeters: 4000, source: "demo", reachable: true },
      { participantId: "p-jayanagar", venueId: "v-unreach", durationMinutes: null, distanceMeters: null, source: "demo", reachable: false },
    ];

    const result = solveFairness({ participants, venues, travelTimes });
    expect(result.rankedVenues.map((v) => v.venue.id)).toEqual(["v-ok"]);
    expect(result.eliminatedVenues.map((v) => v.venue.id)).toEqual(["v-missing", "v-unreach"]);
    expect(result.eliminatedVenues.every((v) => v.fairnessScore === null)).toBe(true);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("handles veto exclusion, repeated vetoes, raw reasons, and all candidates vetoed", () => {
    const request = {
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES,
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    };

    const first = reoptimizeAfterVeto(request, [], {
      venueId: "syn-hebbal-balanced",
      participantId: "p-jayanagar",
      reason: "Already visited yesterday",
    });

    expect(first.added).toBe(true);
    expect(first.vetoRecords[0].reason).toBe("Already visited yesterday");
    expect(first.solution.rankedVenues.some((v) => v.venue.id === "syn-hebbal-balanced")).toBe(
      false
    );

    // Repeated veto is idempotent.
    const duplicate = applyVeto(first.vetoRecords, {
      venueId: "syn-hebbal-balanced",
      reason: "Still no",
    });
    expect(duplicate.added).toBe(false);
    expect(duplicate.vetoRecords).toHaveLength(1);

    // Veto remaining venues.
    const afterAll = solveFairness({
      ...request,
      vetoedIds: BENGALURU_SYNTHETIC_VENUES.map((v) => v.id),
    });
    expect(afterAll.rankedVenues).toHaveLength(0);
    expect(afterAll.warnings.join(" ")).toMatch(/All candidate venues have been vetoed/);
  });

  it("handles empty candidate list and rejects duplicate venue IDs", () => {
    const empty = solveFairness({
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: [],
      travelTimes: [],
    });
    expect(empty.rankedVenues).toEqual([]);
    expect(empty.warnings.join(" ")).toMatch(/No candidate venues/);

    expect(() =>
      solveFairness({
        participants: BENGALURU_DEMO_PARTICIPANTS,
        venues: [BENGALURU_SYNTHETIC_VENUES[0], BENGALURU_SYNTHETIC_VENUES[0]],
        travelTimes: [],
      })
    ).toThrow(/Duplicate venue id/);
  });

  it("validates requests via Zod and returns 200 or 400 from the fairness controller", () => {
    const validPayload = {
      participants: BENGALURU_DEMO_PARTICIPANTS,
      venues: BENGALURU_SYNTHETIC_VENUES,
      travelTimes: BENGALURU_SYNTHETIC_TRAVEL_TIMES,
    };
    expect(FairnessSolveRequestSchema.safeParse(validPayload).success).toBe(true);

    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const next = vi.fn();

    solveFairnessHandler(
      { body: validPayload } as Request,
      { status, json } as unknown as Response,
      next as NextFunction
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();

    // Invalid input (empty participants)
    const badNext = vi.fn();
    solveFairnessHandler(
      { body: { participants: [], venues: [], travelTimes: [] } } as Request,
      { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response,
      badNext as NextFunction
    );
    expect(badNext).toHaveBeenCalledTimes(1);
    expect(badNext.mock.calls[0][0].statusCode).toBe(400);
  });
});
