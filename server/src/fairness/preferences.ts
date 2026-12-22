import type {
  Participant,
  PreferencePenaltyBreakdown,
  Venue,
} from "@middleground/shared";

const round = (value: number, decimals = 4): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const normalize = (value: string): string => value.trim().toLowerCase();

/**
 * Deterministic mapping from INR budget ceiling to venue price level (1..4).
 * Only applied when venue.priceLevel is known (non-null).
 */
export function mapBudgetINRToMaxPriceLevel(maxBudgetINR: number): 1 | 2 | 3 | 4 {
  if (maxBudgetINR <= 400) return 1;
  if (maxBudgetINR <= 900) return 2;
  if (maxBudgetINR <= 1800) return 3;
  return 4;
}

/**
 * Explicit tag conflicts that reliably prove a dietary requirement is violated.
 * Missing dietary tags are NEVER treated as violations — they are tracked as unknown.
 */
const DIETARY_CONFLICT_TAGS: Record<string, readonly string[]> = {
  vegetarian: ["non-veg-only", "steakhouse", "meat-only", "bbq-only"],
  vegan: ["non-veg-only", "steakhouse", "meat-only", "dairy-only"],
  jain: ["non-veg-only", "steakhouse", "meat-only"],
  halal: ["pork-only", "non-halal"],
  "gluten-free": ["bakery-only"],
};

const WEIGHT_PENALTIES = {
  vibeAvoidPerMatch: 0.4,
  vibePreferPerMiss: 0.25,
  budgetExceededPerLevel: 0.35,
  maxTravelExcessCap: 1.0,
  uncertaintyPerUnknownCheck: 0.02,
  uncertaintyCap: 0.1,
} as const;

export interface PreferenceEvaluationResult {
  penalty: number;
  breakdown: PreferencePenaltyBreakdown;
  hasHardViolation: boolean;
}

/**
 * Evaluates participant constraints against a candidate venue deterministically.
 *
 * Rules:
 * - Hard constraints eliminate a venue ONLY when reliable venue metadata explicitly contradicts
 *   a mandatory requirement (e.g., dietary conflict tag).
 * - Unknown venue metadata (null priceLevel, empty tags, missing dietary markers) is tracked
 *   in `unknownMetadataCount` and adds a small bounded uncertainty penalty so incomplete venues
 *   cannot unfairly beat equally strong verified venues.
 * - `maxTravelMinutes` is evaluated as a soft penalty (excess ratio relative to participant limit).
 */
export function evaluateVenuePreferences(
  venue: Venue,
  participants: readonly Participant[],
  travelTimesByParticipantId: ReadonlyMap<string, number | null>
): PreferenceEvaluationResult {
  const venueTags = new Set(venue.tags.map(normalize));
  const venueCategory = normalize(venue.category);
  const hasVenueTags = venueTags.size > 0;

  let dietaryPenalty = 0;
  let budgetPenalty = 0;
  let vibeAvoidPenalty = 0;
  let vibePreferPenalty = 0;
  let maxTravelPenalty = 0;
  let unknownMetadataCount = 0;

  const hardConstraintViolations: string[] = [];
  const softPreferenceNotes: string[] = [];

  for (const participant of participants) {
    const constraint = participant.parsedConstraint;
    if (!constraint) continue;

    // 1. Dietary requirements (hard only when explicit conflicting tag/category is present)
    for (const rawDietary of constraint.dietary) {
      const dietary = normalize(rawDietary);
      if (!dietary) continue;

      const conflicts = DIETARY_CONFLICT_TAGS[dietary] ?? [];
      const contradicted = conflicts.some(
        (conflict) => venueTags.has(conflict) || venueCategory === conflict
      );

      if (contradicted) {
        dietaryPenalty += 1;
        hardConstraintViolations.push(
          `${participant.name}'s dietary requirement "${rawDietary}" conflicts with venue metadata.`
        );
        continue;
      }

      if (!venueTags.has(dietary) && !venueTags.has(`${dietary}-friendly`)) {
        unknownMetadataCount += 1;
        softPreferenceNotes.push(
          `Dietary compatibility for "${rawDietary}" (${participant.name}) is unknown from venue metadata.`
        );
      }
    }

    // 2. Budget ceiling (soft penalty when known to exceed; unknown when priceLevel is null)
    if (constraint.maxBudgetINR !== null) {
      if (venue.priceLevel === null) {
        unknownMetadataCount += 1;
        softPreferenceNotes.push(
          `Venue price level is unknown for ${participant.name}'s budget (₹${constraint.maxBudgetINR}).`
        );
      } else {
        const maxLevel = mapBudgetINRToMaxPriceLevel(constraint.maxBudgetINR);
        if (venue.priceLevel > maxLevel) {
          const levelsOver = venue.priceLevel - maxLevel;
          budgetPenalty += levelsOver * WEIGHT_PENALTIES.budgetExceededPerLevel;
          softPreferenceNotes.push(
            `Price level ${venue.priceLevel} exceeds ${participant.name}'s budget level ${maxLevel} (₹${constraint.maxBudgetINR}).`
          );
        }
      }
    }

    // 3. Vibe to avoid (soft penalty heavier than preferred miss)
    for (const rawAvoid of constraint.vibeAvoid) {
      const avoid = normalize(rawAvoid);
      if (!avoid) continue;

      if (!hasVenueTags) {
        unknownMetadataCount += 1;
        softPreferenceNotes.push(
          `Vibe tags are unavailable to verify avoiding "${rawAvoid}" for ${participant.name}.`
        );
      } else if (venueTags.has(avoid) || venueCategory === avoid) {
        vibeAvoidPenalty += WEIGHT_PENALTIES.vibeAvoidPerMatch;
        softPreferenceNotes.push(
          `Matches avoided vibe "${rawAvoid}" for ${participant.name}.`
        );
      }
    }

    // 4. Preferred vibe (soft penalty when venue tags exist but don't match)
    if (constraint.vibePrefer.length > 0) {
      if (!hasVenueTags) {
        unknownMetadataCount += 1;
        softPreferenceNotes.push(
          `Vibe tags are unavailable to verify preferred vibes for ${participant.name}.`
        );
      } else {
        const normalizedPrefers = constraint.vibePrefer.map(normalize).filter(Boolean);
        const unmatched = normalizedPrefers.filter(
          (pref) => !venueTags.has(pref) && venueCategory !== pref
        );
        if (unmatched.length > 0) {
          vibePreferPenalty +=
            (unmatched.length / normalizedPrefers.length) * WEIGHT_PENALTIES.vibePreferPerMiss;
          softPreferenceNotes.push(
            `Missing preferred vibe(s) (${unmatched.join(", ")}) for ${participant.name}.`
          );
        }
      }
    }

    // 5. Max travel time (treated as a soft preference per specification)
    if (constraint.maxTravelMinutes !== null) {
      const travelTime = travelTimesByParticipantId.get(participant.id) ?? null;
      if (travelTime !== null && travelTime > constraint.maxTravelMinutes) {
        const excessMinutes = travelTime - constraint.maxTravelMinutes;
        const excessRatio = Math.min(
          WEIGHT_PENALTIES.maxTravelExcessCap,
          excessMinutes / constraint.maxTravelMinutes
        );
        maxTravelPenalty += excessRatio;
        softPreferenceNotes.push(
          `Travel time ${round(travelTime, 1)}m exceeds ${participant.name}'s preferred ${constraint.maxTravelMinutes}m limit (+${round(excessMinutes, 1)}m).`
        );
      }
    }
  }

  const groupSize = Math.max(1, participants.length);
  const uncertaintyPenalty = Math.min(
    WEIGHT_PENALTIES.uncertaintyCap,
    unknownMetadataCount * WEIGHT_PENALTIES.uncertaintyPerUnknownCheck
  );

  // Normalize per-participant soft penalties by group size so scores remain comparable across 3–5 friends.
  const rawTotalPenalty =
    (dietaryPenalty + budgetPenalty + vibeAvoidPenalty + vibePreferPenalty + maxTravelPenalty) /
      groupSize +
    uncertaintyPenalty;

  return {
    penalty: round(rawTotalPenalty),
    hasHardViolation: hardConstraintViolations.length > 0,
    breakdown: {
      dietaryPenalty: round(dietaryPenalty / groupSize),
      budgetPenalty: round(budgetPenalty / groupSize),
      vibeAvoidPenalty: round(vibeAvoidPenalty / groupSize),
      vibePreferPenalty: round(vibePreferPenalty / groupSize),
      maxTravelPenalty: round(maxTravelPenalty / groupSize),
      uncertaintyPenalty: round(uncertaintyPenalty),
      unknownMetadataCount,
      hardConstraintViolations,
      softPreferenceNotes,
    },
  };
}
