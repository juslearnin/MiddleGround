import type { Participant, RoomStatus } from "../types";

export const DEMO_CITY = {
  name: "Bengaluru",
  country: "India",
  center: {
    lat: 12.9716,
    lng: 77.5946,
  },
} as const;

export const PARTICIPANT_COLORS = [
  "#38bdf8", // sky-400
  "#a78bfa", // violet-400
  "#34d399", // emerald-400
  "#fbbf24", // amber-400
  "#fb7185", // rose-400
] as const;

/**
 * Approximate demonstration participant locations in Bengaluru, India.
 * These are NOT actual user addresses.
 */
export const DEMO_PARTICIPANTS: readonly Participant[] = [
  {
    id: "demo-a",
    name: "Participant A (Indiranagar)",
    lat: 12.9784,
    lng: 77.6408,
    color: PARTICIPANT_COLORS[0],
    rawConstraint: "",
    parsedConstraint: null,
  },
  {
    id: "demo-b",
    name: "Participant B (Jayanagar)",
    lat: 12.925,
    lng: 77.5938,
    color: PARTICIPANT_COLORS[1],
    rawConstraint: "",
    parsedConstraint: null,
  },
  {
    id: "demo-c",
    name: "Participant C (Yelahanka)",
    lat: 13.1007,
    lng: 77.5963,
    color: PARTICIPANT_COLORS[2],
    rawConstraint: "",
    parsedConstraint: null,
  },
];

export const ROOM_STATUSES: readonly RoomStatus[] = ["idle", "solving", "mediating"];

export const FAIRNESS_SOLVER_VERSION = "2.0.0";

