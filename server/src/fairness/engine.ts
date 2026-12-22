import {
  FAIRNESS_SOLVER_VERSION,
  type FairnessSolveRequest,
  type FairnessSolveResponse,
  type FairnessStrategy,
  type NormalizedScoreComponents,
  type Participant,
  type ParticipantTravelBreakdown,
  type RankedVenue,
  type TravelTimeResult,
  type TravelTimeSource,
  type Venue,
} from "@middleground/shared";
import { evaluateVenuePreferences } from "./preferences";

/**
 * Strategy trade-offs for 3–5 friend meetup fairness optimization:
 *
 * 1. `weighted_normalized` (DEFAULT):
 *    Normalizes average travel time, maximum travel time, travel-time gap, max individual
 *    regret, and preference penalty to [0, 1] across the eligible candidate pool, then minimizes:
 *      Cost = 0.30 * norm(avg) + 0.30 * norm(max) + 0.20 * norm(gap)
 *           + 0.15 * norm(prefPenalty) + 0.05 * norm(maxRegret)
 *    - Strengths: balances efficiency with strong protection against outlier travel burdens
 *      while remaining smooth and interpretable.
 *    - Trade-off: relative normalization means scores reflect trade-offs inside the current pool.
 *
 * 2. `minimax`:
 *    Lexicographically minimizes maxTravelMinutes -> travelTimeGap -> averageTravelMinutes
 *    -> preferencePenalty.
 *    - Strengths: strictly prevents any single participant from bearing an extreme trip.
 *    - Trade-off: may accept a noticeably higher average commute to shave 1 minute off the max.
 *
 * 3. `regret_lexicographic`:
 *    Minimizes rounded maxRegretMinutes (2-minute indifference bands), then maxTravelMinutes,
 *    then travelTimeGap, then averageTravelMinutes, then preferencePenalty.
 *    - Strengths: minimizes opportunity cost relative to each participant's best available venue.
 *    - Trade-off: sensitive to the existence of a single venue very close to one participant.
 */
export const WEIGHTED_NORMALIZED_WEIGHTS = {
  average: 0.3,
  max: 0.3,
  gap: 0.2,
  preferencePenalty: 0.15,
  regret: 0.05,
} as const;

const INELIGIBLE_COST = 1;
const REGRET_BAND_MINUTES = 2;

const round = (value: number, decimals = 4): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

function validateUniqueIds(participants: readonly Participant[], venues: readonly Venue[]): void {
  const participantIds = new Set<string>();
  for (const participant of participants) {
    if (participantIds.has(participant.id)) {
      throw new Error(`Duplicate participant id detected: "${participant.id}".`);
    }
    participantIds.add(participant.id);
  }

  const venueIds = new Set<string>();
  for (const venue of venues) {
    if (venueIds.has(venue.id)) {
      throw new Error(`Duplicate venue id detected: "${venue.id}".`);
    }
    venueIds.add(venue.id);
  }
}

interface CandidateDraft {
  venue: Venue;
  eligible: boolean;
  eliminationReasons: string[];
  travelTimes: TravelTimeResult[];
  travelTimeByParticipant: Map<string, TravelTimeResult | undefined>;
  durationsByParticipant: Map<string, number | null>;
  missingTravelTimeCount: number;
  unreachableParticipantCount: number;
  averageTravelMinutes: number | null;
  maximumTravelMinutes: number | null;
  minimumTravelMinutes: number | null;
  travelTimeGap: number | null;
  preferencePenalty: number;
  preferencePenaltyBreakdown: ReturnType<typeof evaluateVenuePreferences>["breakdown"];
  travelTimeSources: TravelTimeSource[];
}

function indexTravelTimes(
  travelTimes: readonly TravelTimeResult[]
): Map<string, TravelTimeResult> {
  const map = new Map<string, TravelTimeResult>();
  for (const entry of travelTimes) {
    map.set(`${entry.participantId}::${entry.venueId}`, entry);
  }
  return map;
}

function buildNormalizationScale(values: number[]): (v: number) => number {
  if (values.length === 0) return () => 0;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  if (span === 0) return () => 0;
  return (v: number) => clamp01((v - min) / span);
}

function buildExplanation(
  venue: Venue,
  eligible: boolean,
  eliminationReasons: string[],
  avg: number | null,
  max: number | null,
  gap: number | null,
  maxRegret: number | null,
  unknownCount: number
): string {
  if (!eligible) {
    return `Excluded: ${eliminationReasons.join(" ")}`;
  }

  const parts: string[] = [
    `${venue.name}: avg ${round(avg ?? 0, 1)}m, worst-case ${round(max ?? 0, 1)}m, gap ${round(gap ?? 0, 1)}m`,
  ];

  if (maxRegret !== null) {
    parts.push(`max regret ${round(maxRegret, 1)}m`);
  }

  if (unknownCount > 0) {
    parts.push(`${unknownCount} unknown preference check(s)`);
  }

  return `${parts.join(", ")}.`;
}

function compareEligible(
  a: RankedVenue,
  b: RankedVenue,
  strategy: FairnessStrategy
): number {
  if (strategy === "minimax") {
    const maxDiff = (a.maximumTravelMinutes ?? Infinity) - (b.maximumTravelMinutes ?? Infinity);
    if (maxDiff !== 0) return maxDiff;

    const gapDiff = (a.travelTimeGap ?? Infinity) - (b.travelTimeGap ?? Infinity);
    if (gapDiff !== 0) return gapDiff;

    const avgDiff = (a.averageTravelMinutes ?? Infinity) - (b.averageTravelMinutes ?? Infinity);
    if (avgDiff !== 0) return avgDiff;

    const prefDiff = a.preferencePenalty - b.preferencePenalty;
    if (prefDiff !== 0) return prefDiff;

    return a.venue.id.localeCompare(b.venue.id);
  }

  if (strategy === "regret_lexicographic") {
    const aBand = Math.floor((a.maxRegretMinutes ?? Infinity) / REGRET_BAND_MINUTES);
    const bBand = Math.floor((b.maxRegretMinutes ?? Infinity) / REGRET_BAND_MINUTES);
    if (aBand !== bBand) return aBand - bBand;

    const maxDiff = (a.maximumTravelMinutes ?? Infinity) - (b.maximumTravelMinutes ?? Infinity);
    if (maxDiff !== 0) return maxDiff;

    const gapDiff = (a.travelTimeGap ?? Infinity) - (b.travelTimeGap ?? Infinity);
    if (gapDiff !== 0) return gapDiff;

    const avgDiff = (a.averageTravelMinutes ?? Infinity) - (b.averageTravelMinutes ?? Infinity);
    if (avgDiff !== 0) return avgDiff;

    const prefDiff = a.preferencePenalty - b.preferencePenalty;
    if (prefDiff !== 0) return prefDiff;

    return a.venue.id.localeCompare(b.venue.id);
  }

  // Default: weighted_normalized
  const costDiff = a.optimizationCost - b.optimizationCost;
  if (costDiff !== 0) return costDiff;

  const maxDiff = (a.maximumTravelMinutes ?? Infinity) - (b.maximumTravelMinutes ?? Infinity);
  if (maxDiff !== 0) return maxDiff;

  const gapDiff = (a.travelTimeGap ?? Infinity) - (b.travelTimeGap ?? Infinity);
  if (gapDiff !== 0) return gapDiff;

  const avgDiff = (a.averageTravelMinutes ?? Infinity) - (b.averageTravelMinutes ?? Infinity);
  if (avgDiff !== 0) return avgDiff;

  return a.venue.id.localeCompare(b.venue.id);
}

/**
 * Standalone deterministic fairness solver.
 * Independent of Express, Socket.io, LLMs, and external geospatial APIs.
 */
export function solveFairness(request: FairnessSolveRequest): FairnessSolveResponse {
  const { participants, venues, travelTimes } = request;
  const strategy: FairnessStrategy = request.strategy ?? "weighted_normalized";
  const vetoedIds = new Set((request.vetoedIds ?? []).map((id) => id.trim()));

  if (participants.length === 0) {
    throw new Error("At least one participant is required to solve fairness.");
  }

  validateUniqueIds(participants, venues);

  const travelMap = indexTravelTimes(travelTimes);
  const warnings: string[] = [];

  if (venues.length === 0) {
    warnings.push("No candidate venues were provided.");
  }

  const drafts: CandidateDraft[] = [];

  for (const venue of venues) {
    const eliminationReasons: string[] = [];
    const travelTimeByParticipant = new Map<string, TravelTimeResult | undefined>();
    const durationsByParticipant = new Map<string, number | null>();
    const venueTravelTimes: TravelTimeResult[] = [];
    const sourceSet = new Set<TravelTimeSource>();
    let missingTravelTimeCount = 0;
    let unreachableParticipantCount = 0;

    if (vetoedIds.has(venue.id)) {
      eliminationReasons.push(`Venue "${venue.name}" was vetoed.`);
    }

    for (const participant of participants) {
      const entry = travelMap.get(`${participant.id}::${venue.id}`);
      travelTimeByParticipant.set(participant.id, entry);

      if (!entry) {
        missingTravelTimeCount += 1;
        durationsByParticipant.set(participant.id, null);
        eliminationReasons.push(`Missing travel-time record for ${participant.name}.`);
        continue;
      }

      venueTravelTimes.push(entry);
      sourceSet.add(entry.source);

      if (!entry.reachable || entry.durationMinutes === null) {
        unreachableParticipantCount += 1;
        durationsByParticipant.set(participant.id, null);
        eliminationReasons.push(`Venue is unreachable for ${participant.name}.`);
        continue;
      }

      if (!Number.isFinite(entry.durationMinutes) || entry.durationMinutes < 0) {
        missingTravelTimeCount += 1;
        durationsByParticipant.set(participant.id, null);
        eliminationReasons.push(`Invalid travel-time value for ${participant.name}.`);
        continue;
      }

      durationsByParticipant.set(participant.id, entry.durationMinutes);
    }

    const prefEval = evaluateVenuePreferences(venue, participants, durationsByParticipant);
    if (prefEval.hasHardViolation) {
      eliminationReasons.push(...prefEval.breakdown.hardConstraintViolations);
    }

    const validDurations = participants
      .map((p) => durationsByParticipant.get(p.id) ?? null)
      .filter((d): d is number => d !== null);

    const hasCompleteTravelTimes = validDurations.length === participants.length;
    const averageTravelMinutes = hasCompleteTravelTimes
      ? round(validDurations.reduce((sum, d) => sum + d, 0) / validDurations.length)
      : null;
    const maximumTravelMinutes = hasCompleteTravelTimes ? round(Math.max(...validDurations)) : null;
    const minimumTravelMinutes = hasCompleteTravelTimes ? round(Math.min(...validDurations)) : null;
    const travelTimeGap =
      maximumTravelMinutes !== null && minimumTravelMinutes !== null
        ? round(maximumTravelMinutes - minimumTravelMinutes)
        : null;

    if (missingTravelTimeCount > 0) {
      warnings.push(
        `Venue "${venue.name}" is missing ${missingTravelTimeCount} travel-time record(s).`
      );
    }
    if (unreachableParticipantCount > 0) {
      warnings.push(
        `Venue "${venue.name}" is unreachable for ${unreachableParticipantCount} participant(s).`
      );
    }

    drafts.push({
      venue,
      eligible: eliminationReasons.length === 0 && hasCompleteTravelTimes,
      eliminationReasons,
      travelTimes: venueTravelTimes,
      travelTimeByParticipant,
      durationsByParticipant,
      missingTravelTimeCount,
      unreachableParticipantCount,
      averageTravelMinutes,
      maximumTravelMinutes,
      minimumTravelMinutes,
      travelTimeGap,
      preferencePenalty: prefEval.penalty,
      preferencePenaltyBreakdown: prefEval.breakdown,
      travelTimeSources: Array.from(sourceSet).sort(),
    });
  }

  const eligibleDrafts = drafts.filter((d) => d.eligible);

  // Best travel time per participant across eligible venues (for regret calculation).
  const bestTimeByParticipant = new Map<string, number>();
  for (const participant of participants) {
    const times = eligibleDrafts
      .map((d) => d.durationsByParticipant.get(participant.id) ?? null)
      .filter((t): t is number => t !== null);
    if (times.length > 0) {
      bestTimeByParticipant.set(participant.id, Math.min(...times));
    }
  }

  // Compute regret values on eligible drafts.
  const regretStatsByVenueId = new Map<
    string,
    { maxRegret: number | null; avgRegret: number | null }
  >();
  for (const draft of eligibleDrafts) {
    const regrets: number[] = [];
    for (const participant of participants) {
      const time = draft.durationsByParticipant.get(participant.id);
      const best = bestTimeByParticipant.get(participant.id);
      if (time !== null && time !== undefined && best !== undefined) {
        regrets.push(Math.max(0, time - best));
      }
    }
    if (regrets.length === participants.length) {
      const maxRegret = round(Math.max(...regrets));
      const avgRegret = round(regrets.reduce((sum, r) => sum + r, 0) / regrets.length);
      regretStatsByVenueId.set(draft.venue.id, { maxRegret, avgRegret });
    } else {
      regretStatsByVenueId.set(draft.venue.id, { maxRegret: null, avgRegret: null });
    }
  }

  // Build candidate-pool normalization scales across eligible venues only.
  const normAvg = buildNormalizationScale(
    eligibleDrafts.map((d) => d.averageTravelMinutes).filter((v): v is number => v !== null)
  );
  const normMax = buildNormalizationScale(
    eligibleDrafts.map((d) => d.maximumTravelMinutes).filter((v): v is number => v !== null)
  );
  const normGap = buildNormalizationScale(
    eligibleDrafts.map((d) => d.travelTimeGap).filter((v): v is number => v !== null)
  );
  const normPref = buildNormalizationScale(eligibleDrafts.map((d) => d.preferencePenalty));
  const normRegret = buildNormalizationScale(
    eligibleDrafts
      .map((d) => regretStatsByVenueId.get(d.venue.id)?.maxRegret ?? null)
      .filter((v): v is number => v !== null)
  );

  const rankedVenues: RankedVenue[] = [];
  const eliminatedVenues: RankedVenue[] = [];

  for (const draft of drafts) {
    const regretStats = regretStatsByVenueId.get(draft.venue.id) ?? {
      maxRegret: null,
      avgRegret: null,
    };

    const travelTimeBreakdown: ParticipantTravelBreakdown[] = participants.map((participant) => {
      const raw = draft.travelTimeByParticipant.get(participant.id);
      const duration = draft.durationsByParticipant.get(participant.id) ?? null;
      const best = bestTimeByParticipant.get(participant.id);
      const regretMinutes =
        draft.eligible && duration !== null && best !== undefined
          ? round(Math.max(0, duration - best))
          : null;

      return {
        participantId: participant.id,
        participantName: participant.name,
        durationMinutes: duration,
        distanceMeters: raw?.distanceMeters ?? null,
        reachable: raw?.reachable ?? false,
        source: raw?.source ?? "missing",
        regretMinutes,
      };
    });

    const dataProvenance = {
      venueSource: draft.venue.dataSource,
      travelTimeSources: draft.travelTimeSources,
      missingTravelTimeCount: draft.missingTravelTimeCount,
      unreachableParticipantCount: draft.unreachableParticipantCount,
      unknownPreferenceChecks: draft.preferencePenaltyBreakdown.unknownMetadataCount,
    };

    if (!draft.eligible) {
      eliminatedVenues.push({
        venue: draft.venue,
        eligible: false,
        eliminationReasons: draft.eliminationReasons,
        travelTimes: draft.travelTimes,
        travelTimeBreakdown,
        averageTravelMinutes: draft.averageTravelMinutes,
        maximumTravelMinutes: draft.maximumTravelMinutes,
        minimumTravelMinutes: draft.minimumTravelMinutes,
        travelTimeGap: draft.travelTimeGap,
        maxRegretMinutes: null,
        averageRegretMinutes: null,
        preferencePenalty: draft.preferencePenalty,
        preferencePenaltyBreakdown: draft.preferencePenaltyBreakdown,
        normalizedComponents: null,
        optimizationCost: INELIGIBLE_COST,
        fairnessScore: null,
        dataProvenance,
        explanation: buildExplanation(
          draft.venue,
          false,
          draft.eliminationReasons,
          draft.averageTravelMinutes,
          draft.maximumTravelMinutes,
          draft.travelTimeGap,
          null,
          draft.preferencePenaltyBreakdown.unknownMetadataCount
        ),
      });
      continue;
    }

    const normalizedComponents: NormalizedScoreComponents = {
      average: round(normAvg(draft.averageTravelMinutes ?? 0)),
      max: round(normMax(draft.maximumTravelMinutes ?? 0)),
      gap: round(normGap(draft.travelTimeGap ?? 0)),
      regret: round(normRegret(regretStats.maxRegret ?? 0)),
      preferencePenalty: round(normPref(draft.preferencePenalty)),
    };

    const optimizationCost = round(
      clamp01(
        WEIGHTED_NORMALIZED_WEIGHTS.average * normalizedComponents.average +
          WEIGHTED_NORMALIZED_WEIGHTS.max * normalizedComponents.max +
          WEIGHTED_NORMALIZED_WEIGHTS.gap * normalizedComponents.gap +
          WEIGHTED_NORMALIZED_WEIGHTS.preferencePenalty * normalizedComponents.preferencePenalty +
          WEIGHTED_NORMALIZED_WEIGHTS.regret * normalizedComponents.regret
      )
    );

    const fairnessScore = round(100 * (1 - optimizationCost), 1);

    rankedVenues.push({
      venue: draft.venue,
      eligible: true,
      eliminationReasons: [],
      travelTimes: draft.travelTimes,
      travelTimeBreakdown,
      averageTravelMinutes: draft.averageTravelMinutes,
      maximumTravelMinutes: draft.maximumTravelMinutes,
      minimumTravelMinutes: draft.minimumTravelMinutes,
      travelTimeGap: draft.travelTimeGap,
      maxRegretMinutes: regretStats.maxRegret,
      averageRegretMinutes: regretStats.avgRegret,
      preferencePenalty: draft.preferencePenalty,
      preferencePenaltyBreakdown: draft.preferencePenaltyBreakdown,
      normalizedComponents,
      optimizationCost,
      fairnessScore,
      dataProvenance,
      explanation: buildExplanation(
        draft.venue,
        true,
        [],
        draft.averageTravelMinutes,
        draft.maximumTravelMinutes,
        draft.travelTimeGap,
        regretStats.maxRegret,
        draft.preferencePenaltyBreakdown.unknownMetadataCount
      ),
    });
  }

  rankedVenues.sort((a, b) => compareEligible(a, b, strategy));
  eliminatedVenues.sort((a, b) => a.venue.id.localeCompare(b.venue.id));

  const vetoedCount = venues.filter((v) => vetoedIds.has(v.id)).length;
  if (venues.length > 0 && rankedVenues.length === 0) {
    if (vetoedCount === venues.length) {
      warnings.push("All candidate venues have been vetoed.");
    } else {
      warnings.push("No eligible candidate venues remain after constraints and reachability checks.");
    }
  }

  return {
    strategy,
    rankedVenues,
    eliminatedVenues,
    warnings,
    metadata: {
      participantCount: participants.length,
      candidateVenueCount: venues.length,
      eligibleVenueCount: rankedVenues.length,
      vetoedCount,
      solverVersion: FAIRNESS_SOLVER_VERSION,
    },
  };
}
