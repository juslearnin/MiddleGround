import type { Participant, TravelTimeResult, Venue } from "@middleground/shared";

/**
 * SYNTHETIC DEMONSTRATION FIXTURE — NOT REAL ROAD-NETWORK ROUTING DATA.
 *
 * Uses approximate Bengaluru neighborhood coordinates for:
 * - Participant A: Indiranagar
 * - Participant B: Jayanagar
 * - Participant C: Yelahanka New Town
 */
export const BENGALURU_DEMO_PARTICIPANTS: Participant[] = [
  {
    id: "p-indiranagar",
    name: "Participant A (Indiranagar)",
    lat: 12.9784,
    lng: 77.6408,
    color: "#38bdf8",
    rawConstraint: "Vegetarian friendly, quiet cafe, under ₹900, prefer <=35 mins",
    parsedConstraint: {
      dietary: ["vegetarian"],
      maxBudgetINR: 900,
      vibeAvoid: ["loud"],
      vibePrefer: ["quiet", "coffee"],
      maxTravelMinutes: 35,
    },
  },
  {
    id: "p-jayanagar",
    name: "Participant B (Jayanagar)",
    lat: 12.925,
    lng: 77.5938,
    color: "#a78bfa",
    rawConstraint: "Outdoor seating preferred, avoid loud pubs, prefer <=35 mins",
    parsedConstraint: {
      dietary: [],
      maxBudgetINR: 1000,
      vibeAvoid: ["loud"],
      vibePrefer: ["outdoor"],
      maxTravelMinutes: 35,
    },
  },
  {
    id: "p-yelahanka",
    name: "Participant C (Yelahanka New Town)",
    lat: 13.1007,
    lng: 77.5963,
    color: "#34d399",
    rawConstraint: "Budget under ₹900, prefer <=35 mins",
    parsedConstraint: {
      dietary: [],
      maxBudgetINR: 900,
      vibeAvoid: [],
      vibePrefer: [],
      maxTravelMinutes: 35,
    },
  },
];

export const BENGALURU_SYNTHETIC_VENUES: Venue[] = [
  {
    id: "syn-mg-road-midpoint",
    name: "Synthetic Central Hub (Naive Midpoint)",
    lat: 12.975,
    lng: 77.606,
    category: "cafe",
    tags: ["coffee", "vegetarian", "quiet", "outdoor"],
    address: "Synthetic address — demo only",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "syn-hebbal-balanced",
    name: "Synthetic Balanced Roasters",
    lat: 13.025,
    lng: 77.602,
    category: "cafe",
    tags: ["coffee", "vegetarian", "quiet", "outdoor"],
    address: "Synthetic address — demo only",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "syn-koramangala-loud",
    name: "Synthetic South Pub",
    lat: 12.935,
    lng: 77.618,
    category: "bar",
    tags: ["loud", "non-veg-only"],
    address: "Synthetic address — demo only",
    priceLevel: 3,
    dataSource: "demo",
  },
  {
    id: "syn-unknown-metadata",
    name: "Synthetic Unverified Spot",
    lat: 13.022,
    lng: 77.604,
    category: "cafe",
    tags: [],
    address: null,
    priceLevel: null,
    dataSource: "demo",
  },
];

/**
 * Synthetic travel times (minutes) illustrating why naive midpoint/lowest average
 * can penalize an outer participant (Yelahanka New Town):
 *
 * - syn-mg-road-midpoint: 14m / 18m / 49m -> avg 27.0m, max 49m, gap 35m (unfair outlier!)
 * - syn-hebbal-balanced:  28m / 31m / 25m -> avg 28.0m, max 31m, gap 6m  (fair compromise!)
 * - syn-koramangala-loud: 15m / 12m / 60m -> eliminated by vegetarian conflict + unfair
 * - syn-unknown-metadata: 28m / 31m / 25m -> same times as balanced, but missing metadata
 */
export const BENGALURU_SYNTHETIC_TRAVEL_TIMES: TravelTimeResult[] = [
  // syn-mg-road-midpoint
  { participantId: "p-indiranagar", venueId: "syn-mg-road-midpoint", durationMinutes: 14, distanceMeters: 4200, source: "demo", reachable: true },
  { participantId: "p-jayanagar", venueId: "syn-mg-road-midpoint", durationMinutes: 18, distanceMeters: 5900, source: "demo", reachable: true },
  { participantId: "p-yelahanka", venueId: "syn-mg-road-midpoint", durationMinutes: 49, distanceMeters: 16500, source: "demo", reachable: true },

  // syn-hebbal-balanced
  { participantId: "p-indiranagar", venueId: "syn-hebbal-balanced", durationMinutes: 28, distanceMeters: 8500, source: "demo", reachable: true },
  { participantId: "p-jayanagar", venueId: "syn-hebbal-balanced", durationMinutes: 31, distanceMeters: 11200, source: "demo", reachable: true },
  { participantId: "p-yelahanka", venueId: "syn-hebbal-balanced", durationMinutes: 25, distanceMeters: 8900, source: "demo", reachable: true },

  // syn-koramangala-loud
  { participantId: "p-indiranagar", venueId: "syn-koramangala-loud", durationMinutes: 15, distanceMeters: 4800, source: "demo", reachable: true },
  { participantId: "p-jayanagar", venueId: "syn-koramangala-loud", durationMinutes: 12, distanceMeters: 3500, source: "demo", reachable: true },
  { participantId: "p-yelahanka", venueId: "syn-koramangala-loud", durationMinutes: 60, distanceMeters: 21000, source: "demo", reachable: true },

  // syn-unknown-metadata
  { participantId: "p-indiranagar", venueId: "syn-unknown-metadata", durationMinutes: 28, distanceMeters: 8400, source: "demo", reachable: true },
  { participantId: "p-jayanagar", venueId: "syn-unknown-metadata", durationMinutes: 31, distanceMeters: 11100, source: "demo", reachable: true },
  { participantId: "p-yelahanka", venueId: "syn-unknown-metadata", durationMinutes: 25, distanceMeters: 8800, source: "demo", reachable: true },
];
