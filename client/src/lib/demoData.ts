import type {
  FairnessSolveResponse,
  Participant,
  RoomSnapshot,
  TravelTimeResult,
  Venue,
} from "@middleground/shared";

export interface ActivityEntry {
  id: string;
  kind:
    | "joined"
    | "left"
    | "preferences"
    | "veto"
    | "reranked"
    | "selected"
    | "presence"
    | "system";
  message: string;
  timestamp: number;
  source: "server" | "local";
}

/**
 * Clearly labeled SYNTHETIC Bengaluru demo dataset for instant preview mode
 * when no live room is connected or the user chooses "Try Bengaluru Demo".
 * All travel times are synthetic estimates — NOT live OSRM road-network results.
 */
export const BENGALURU_DEMO_PARTICIPANTS: Participant[] = [
  {
    id: "demo-indiranagar",
    name: "Aarav (Indiranagar)",
    lat: 12.9784,
    lng: 77.6408,
    color: "#38bdf8",
    rawConstraint: "Vegetarian, quiet cafe under ₹900, prefer <=35 mins",
    parsedConstraint: {
      dietary: ["vegetarian"],
      maxBudgetINR: 900,
      vibeAvoid: ["loud"],
      vibePrefer: ["quiet", "coffee"],
      maxTravelMinutes: 35,
    },
  },
  {
    id: "demo-jayanagar",
    name: "Maya (Jayanagar)",
    lat: 12.925,
    lng: 77.5938,
    color: "#a78bfa",
    rawConstraint: "Outdoor seating, avoid loud bars, prefer <=35 mins",
    parsedConstraint: {
      dietary: [],
      maxBudgetINR: 1000,
      vibeAvoid: ["loud"],
      vibePrefer: ["outdoor"],
      maxTravelMinutes: 35,
    },
  },
  {
    id: "demo-yelahanka",
    name: "Rohan (Yelahanka)",
    lat: 13.1007,
    lng: 77.5963,
    color: "#34d399",
    rawConstraint: "Under ₹900, prefer <=35 mins",
    parsedConstraint: {
      dietary: [],
      maxBudgetINR: 900,
      vibeAvoid: [],
      vibePrefer: [],
      maxTravelMinutes: 35,
    },
  },
];

export const BENGALURU_DEMO_VENUES: Venue[] = [
  {
    id: "demo-hebbal-roasters",
    name: "Hebbal Garden Roasters (Demo)",
    lat: 13.0298,
    lng: 77.5992,
    category: "cafe",
    tags: ["coffee", "vegetarian", "quiet", "outdoor", "wifi"],
    address: "Synthetic demo location near Hebbal, Bengaluru",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "demo-malleshwaram-courtyard",
    name: "Malleshwaram Courtyard Cafe (Demo)",
    lat: 13.0031,
    lng: 77.571,
    category: "cafe",
    tags: ["coffee", "vegetarian", "quiet", "outdoor"],
    address: "Synthetic demo location near Malleshwaram, Bengaluru",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "demo-mg-road-hub",
    name: "Central Hub Cafe (Naive Midpoint Demo)",
    lat: 12.9756,
    lng: 77.6066,
    category: "cafe",
    tags: ["coffee", "vegetarian", "outdoor"],
    address: "Synthetic demo location near MG Road, Bengaluru",
    priceLevel: 2,
    dataSource: "demo",
  },
  {
    id: "demo-sankey-terrace",
    name: "Sankey Terrace Bistro (Demo)",
    lat: 13.0124,
    lng: 77.5841,
    category: "restaurant",
    tags: ["outdoor", "vegetarian", "wifi"],
    address: "Synthetic demo location near Sadashivanagar, Bengaluru",
    priceLevel: 3,
    dataSource: "demo",
  },
];

export const BENGALURU_DEMO_TRAVEL_TIMES: TravelTimeResult[] = [
  // Hebbal Garden Roasters: 28 / 31 / 25 -> avg 28, max 31, gap 6 (FAIREST)
  { participantId: "demo-indiranagar", venueId: "demo-hebbal-roasters", durationMinutes: 28, distanceMeters: 8500, source: "demo", reachable: true },
  { participantId: "demo-jayanagar", venueId: "demo-hebbal-roasters", durationMinutes: 31, distanceMeters: 11200, source: "demo", reachable: true },
  { participantId: "demo-yelahanka", venueId: "demo-hebbal-roasters", durationMinutes: 25, distanceMeters: 8900, source: "demo", reachable: true },

  // Malleshwaram Courtyard: 24 / 23 / 34 -> avg 27, max 34, gap 11
  { participantId: "demo-indiranagar", venueId: "demo-malleshwaram-courtyard", durationMinutes: 24, distanceMeters: 8100, source: "demo", reachable: true },
  { participantId: "demo-jayanagar", venueId: "demo-malleshwaram-courtyard", durationMinutes: 23, distanceMeters: 9300, source: "demo", reachable: true },
  { participantId: "demo-yelahanka", venueId: "demo-malleshwaram-courtyard", durationMinutes: 34, distanceMeters: 13400, source: "demo", reachable: true },

  // Central Hub (Naive Midpoint): 14 / 18 / 49 -> avg 27, max 49, gap 35 (UNFAIR OUTLIER)
  { participantId: "demo-indiranagar", venueId: "demo-mg-road-hub", durationMinutes: 14, distanceMeters: 4200, source: "demo", reachable: true },
  { participantId: "demo-jayanagar", venueId: "demo-mg-road-hub", durationMinutes: 18, distanceMeters: 5900, source: "demo", reachable: true },
  { participantId: "demo-yelahanka", venueId: "demo-mg-road-hub", durationMinutes: 49, distanceMeters: 16500, source: "demo", reachable: true },

  // Sankey Terrace: 26 / 27 / 32 -> avg 28.3, max 32, gap 6 (price level 3)
  { participantId: "demo-indiranagar", venueId: "demo-sankey-terrace", durationMinutes: 26, distanceMeters: 8200, source: "demo", reachable: true },
  { participantId: "demo-jayanagar", venueId: "demo-sankey-terrace", durationMinutes: 27, distanceMeters: 9800, source: "demo", reachable: true },
  { participantId: "demo-yelahanka", venueId: "demo-sankey-terrace", durationMinutes: 32, distanceMeters: 12100, source: "demo", reachable: true },
];

export function buildDemoRoomSnapshot(
  solution: FairnessSolveResponse,
  vetoedIds: string[] = []
): RoomSnapshot {
  const now = Date.now();
  return {
    id: "BLR-DEMO",
    version: 1,
    participants: BENGALURU_DEMO_PARTICIPANTS,
    presence: BENGALURU_DEMO_PARTICIPANTS.map((p) => ({
      participantId: p.id,
      connected: true,
      lastSeenAt: now,
    })),
    venues: BENGALURU_DEMO_VENUES,
    travelTimes: BENGALURU_DEMO_TRAVEL_TIMES,
    rankedVenues: solution.rankedVenues,
    eliminatedVenues: solution.eliminatedVenues,
    vetoedIds,
    status: "idle",
    stale: false,
    staleReason: null,
    discoveryConfig: {
      searchRadiusMeters: 3000,
      categories: ["cafe", "restaurant"],
      transportMode: "driving",
      maxVenues: 30,
    },
    lastSolverStrategy: solution.strategy,
    warnings: [
      "Demo Mode active: displaying synthetic Bengaluru venues and travel times ranked by the real backend fairness engine.",
    ],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Deterministic Bengaluru city presets for fast location selection without requiring manual lat/lng.
 */
export const BENGALURU_AREA_PRESETS = [
  { label: "Indiranagar", lat: 12.9784, lng: 77.6408 },
  { label: "Jayanagar", lat: 12.925, lng: 77.5938 },
  { label: "Yelahanka New Town", lat: 13.1007, lng: 77.5963 },
  { label: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { label: "Malleshwaram", lat: 13.0031, lng: 77.571 },
  { label: "Hebbal", lat: 13.0358, lng: 77.597 },
  { label: "MG Road", lat: 12.9756, lng: 77.6066 },
  { label: "Whitefield", lat: 12.9698, lng: 77.7499 },
] as const;
