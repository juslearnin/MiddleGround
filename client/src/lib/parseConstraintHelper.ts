import type { ParsedConstraint } from "@middleground/shared";

/**
 * Lightweight client-side keyword extractor for previewing preference chips
 * before Gemini structured parsing is integrated. Never used for fairness math.
 */
export function parseRawConstraintLocally(raw: string): ParsedConstraint | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;

  const dietary: string[] = [];
  for (const tag of ["vegetarian", "vegan", "jain", "halal", "gluten-free"]) {
    if (text.includes(tag) || (tag === "vegetarian" && /\bveg\b/.test(text))) {
      dietary.push(tag);
    }
  }

  const budgetMatch = text.match(/(?:under|below|max|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i);
  const maxBudgetINR = budgetMatch ? Number.parseInt(budgetMatch[1], 10) : null;

  const travelMatch = text.match(/(?:under|below|max|<=?|within)\s*(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/i);
  const maxTravelMinutes = travelMatch ? Number.parseInt(travelMatch[1], 10) : null;

  const vibeAvoid: string[] = [];
  for (const avoidWord of ["loud", "crowded", "noisy"]) {
    if (text.includes(`avoid ${avoidWord}`) || text.includes(`no ${avoidWord}`) || text.includes(`not ${avoidWord}`)) {
      vibeAvoid.push(avoidWord);
    }
  }

  const vibePrefer: string[] = [];
  for (const prefWord of ["quiet", "outdoor", "coffee", "wifi", "rooftop", "cozy"]) {
    if (text.includes(prefWord) && !vibeAvoid.includes(prefWord)) {
      vibePrefer.push(prefWord);
    }
  }

  return {
    dietary: [...new Set(dietary)],
    maxBudgetINR: maxBudgetINR && Number.isFinite(maxBudgetINR) && maxBudgetINR > 0 ? maxBudgetINR : null,
    vibeAvoid: [...new Set(vibeAvoid)],
    vibePrefer: [...new Set(vibePrefer)],
    maxTravelMinutes:
      maxTravelMinutes && Number.isFinite(maxTravelMinutes) && maxTravelMinutes > 0 && maxTravelMinutes <= 300
        ? maxTravelMinutes
        : null,
  };
}
