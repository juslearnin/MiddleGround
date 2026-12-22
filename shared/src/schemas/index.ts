import { z } from "zod";

export const LatitudeSchema = z.number().finite().min(-90).max(90);
export const LongitudeSchema = z.number().finite().min(-180).max(180);

export const ParticipantIdSchema = z
  .string()
  .trim()
  .min(1, "Participant ID is required")
  .max(64, "Participant ID must be 64 characters or fewer")
  .regex(/^[a-zA-Z0-9_-]+$/, "Participant ID may only contain letters, numbers, _ and -");

export const ParticipantNameSchema = z
  .string()
  .trim()
  .min(1, "Participant name is required")
  .max(80, "Participant name must be 80 characters or fewer");

export const VenueIdSchema = z
  .string()
  .trim()
  .min(1, "Venue ID is required")
  .max(128, "Venue ID must be 128 characters or fewer");

export const RoomIdSchema = z
  .string()
  .trim()
  .min(4, "Room ID must be at least 4 characters")
  .max(32, "Room ID must be 32 characters or fewer")
  .regex(/^[a-zA-Z0-9_-]+$/, "Room ID may only contain letters, numbers, _ and -");

export const HexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code");

export const RawConstraintSchema = z
  .string()
  .max(500, "Preference input must be 500 characters or fewer");

export const ParsedConstraintSchema = z.object({
  dietary: z.array(z.string().trim().min(1)).default([]),
  maxBudgetINR: z.number().finite().positive().nullable(),
  vibeAvoid: z.array(z.string().trim().min(1)).default([]),
  vibePrefer: z.array(z.string().trim().min(1)).default([]),
  maxTravelMinutes: z.number().finite().positive().max(300).nullable(),
});

export const ParticipantSchema = z.object({
  id: ParticipantIdSchema,
  name: ParticipantNameSchema,
  lat: LatitudeSchema,
  lng: LongitudeSchema,
  color: HexColorSchema,
  rawConstraint: RawConstraintSchema,
  parsedConstraint: ParsedConstraintSchema.nullable(),
});

export const VenueDataSourceSchema = z.enum(["overpass", "cache", "demo"]);

export const VenueSchema = z.object({
  id: VenueIdSchema,
  name: z.string().trim().min(1).max(160),
  lat: LatitudeSchema,
  lng: LongitudeSchema,
  category: z.string().trim().min(1).max(80),
  tags: z.array(z.string().trim().min(1)),
  address: z.string().trim().min(1).max(240).nullable(),
  priceLevel: z.number().int().min(1).max(4).nullable(),
  dataSource: VenueDataSourceSchema,
});

export const TravelTimeSourceSchema = z.enum(["osrm", "estimated", "demo"]);

export const TravelTimeResultSchema = z.object({
  participantId: ParticipantIdSchema,
  venueId: VenueIdSchema,
  durationMinutes: z.number().finite().nonnegative().nullable(),
  distanceMeters: z.number().finite().nonnegative().nullable(),
  source: TravelTimeSourceSchema,
  reachable: z.boolean(),
});

export const ParticipantTravelBreakdownSchema = z.object({
  participantId: ParticipantIdSchema,
  participantName: ParticipantNameSchema,
  durationMinutes: z.number().finite().nonnegative().nullable(),
  distanceMeters: z.number().finite().nonnegative().nullable(),
  reachable: z.boolean(),
  source: z.union([TravelTimeSourceSchema, z.literal("missing")]),
  regretMinutes: z.number().finite().nonnegative().nullable(),
});

export const PreferencePenaltyBreakdownSchema = z.object({
  dietaryPenalty: z.number().finite().nonnegative(),
  budgetPenalty: z.number().finite().nonnegative(),
  vibeAvoidPenalty: z.number().finite().nonnegative(),
  vibePreferPenalty: z.number().finite().nonnegative(),
  maxTravelPenalty: z.number().finite().nonnegative(),
  uncertaintyPenalty: z.number().finite().nonnegative(),
  unknownMetadataCount: z.number().int().nonnegative(),
  hardConstraintViolations: z.array(z.string()),
  softPreferenceNotes: z.array(z.string()),
});

export const NormalizedScoreComponentsSchema = z.object({
  average: z.number().finite().min(0).max(1),
  max: z.number().finite().min(0).max(1),
  gap: z.number().finite().min(0).max(1),
  regret: z.number().finite().min(0).max(1),
  preferencePenalty: z.number().finite().min(0).max(1),
});

export const VenueDataProvenanceSchema = z.object({
  venueSource: VenueDataSourceSchema,
  travelTimeSources: z.array(TravelTimeSourceSchema),
  missingTravelTimeCount: z.number().int().nonnegative(),
  unreachableParticipantCount: z.number().int().nonnegative(),
  unknownPreferenceChecks: z.number().int().nonnegative(),
});

export const RankedVenueSchema = z.object({
  venue: VenueSchema,
  eligible: z.boolean(),
  eliminationReasons: z.array(z.string()),
  travelTimes: z.array(TravelTimeResultSchema),
  travelTimeBreakdown: z.array(ParticipantTravelBreakdownSchema),
  averageTravelMinutes: z.number().finite().nonnegative().nullable(),
  maximumTravelMinutes: z.number().finite().nonnegative().nullable(),
  minimumTravelMinutes: z.number().finite().nonnegative().nullable(),
  travelTimeGap: z.number().finite().nonnegative().nullable(),
  maxRegretMinutes: z.number().finite().nonnegative().nullable(),
  averageRegretMinutes: z.number().finite().nonnegative().nullable(),
  preferencePenalty: z.number().finite().nonnegative(),
  preferencePenaltyBreakdown: PreferencePenaltyBreakdownSchema,
  normalizedComponents: NormalizedScoreComponentsSchema.nullable(),
  optimizationCost: z.number().finite().nonnegative(),
  fairnessScore: z.number().finite().min(0).max(100).nullable(),
  dataProvenance: VenueDataProvenanceSchema,
  explanation: z.string(),
});

export const FairnessStrategySchema = z.enum([
  "weighted_normalized",
  "minimax",
  "regret_lexicographic",
]);

export const VetoRecordSchema = z.object({
  venueId: VenueIdSchema,
  participantId: ParticipantIdSchema.optional(),
  reason: z.string().trim().max(300).optional(),
  createdAt: z.number().int().nonnegative(),
});

export const FairnessSolveRequestSchema = z.object({
  participants: z.array(ParticipantSchema).min(1, "At least one participant is required"),
  venues: z.array(VenueSchema),
  travelTimes: z.array(TravelTimeResultSchema),
  vetoedIds: z.array(VenueIdSchema).default([]),
  strategy: FairnessStrategySchema.default("weighted_normalized"),
});

export const FairnessSolveResponseSchema = z.object({
  strategy: FairnessStrategySchema,
  rankedVenues: z.array(RankedVenueSchema),
  eliminatedVenues: z.array(RankedVenueSchema),
  warnings: z.array(z.string()),
  metadata: z.object({
    participantCount: z.number().int().nonnegative(),
    candidateVenueCount: z.number().int().nonnegative(),
    eligibleVenueCount: z.number().int().nonnegative(),
    vetoedCount: z.number().int().nonnegative(),
    solverVersion: z.string(),
  }),
});

export const RoomStatusSchema = z.enum(["idle", "solving", "mediating"]);

export const RoomStateSchema = z.object({
  id: RoomIdSchema,
  users: z.array(ParticipantSchema),
  venues: z.array(RankedVenueSchema),
  vetoedIds: z.array(VenueIdSchema),
  status: RoomStatusSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("middleground-api"),
  timestamp: z.number().int().nonnegative(),
});

export const JoinRoomInputSchema = z.object({
  roomId: RoomIdSchema,
  name: ParticipantNameSchema.optional(),
});

export const PreferenceInputSchema = z.object({
  participantId: ParticipantIdSchema,
  rawConstraint: RawConstraintSchema,
});

export const VenueCategorySchema = z.enum(["cafe", "restaurant"]);
export const TransportModeSchema = z.enum(["driving"]);

export const GeocodeRequestSchema = z.object({
  query: z.string().trim().min(2, "Search query must be at least 2 characters").max(200),
  cityBias: z.string().trim().min(1).max(80).optional(),
  manualLat: LatitudeSchema.optional(),
  manualLng: LongitudeSchema.optional(),
});

export const GeospatialDiscoverRequestSchema = z.object({
  participants: z.array(ParticipantSchema).min(1, "At least one participant is required"),
  searchRadiusMeters: z.number().finite().int().min(250).max(10000).default(3000),
  categories: z.array(VenueCategorySchema).min(1).default(["cafe", "restaurant"]),
  transportMode: TransportModeSchema.default("driving"),
  maxVenues: z.number().finite().int().min(1).max(60).default(30),
});

export const GeospatialSolveRequestSchema = GeospatialDiscoverRequestSchema.extend({
  vetoedIds: z.array(VenueIdSchema).default([]),
  strategy: FairnessStrategySchema.default("weighted_normalized"),
});

export const InviteCodeSchema = z
  .string()
  .trim()
  .min(6, "Invite code must be at least 6 characters")
  .max(16, "Invite code must be 16 characters or fewer")
  .regex(/^[a-zA-Z0-9]+$/, "Invite code must be alphanumeric")
  .transform((val) => val.toUpperCase());

export const CreateRoomRequestSchema = z
  .object({
    name: ParticipantNameSchema,
    lat: LatitudeSchema,
    lng: LongitudeSchema,
    rawConstraint: RawConstraintSchema.default(""),
  })
  .strict();

export const JoinRoomRequestSchema = z
  .object({
    inviteCode: InviteCodeSchema,
    name: ParticipantNameSchema,
    lat: LatitudeSchema,
    lng: LongitudeSchema,
    rawConstraint: RawConstraintSchema.default(""),
  })
  .strict();

export const UpdatePreferencesRequestSchema = z
  .object({
    rawConstraint: RawConstraintSchema,
    parsedConstraint: ParsedConstraintSchema.nullable(),
  })
  .strict();

export const VetoVenueRequestSchema = z
  .object({
    venueId: VenueIdSchema,
    reason: z.string().trim().max(300, "Veto reason must be 300 characters or fewer").optional(),
  })
  .strict();

export const RoomDiscoverAndSolveRequestSchema = z
  .object({
    searchRadiusMeters: z.number().finite().int().min(250).max(10000).default(3000),
    categories: z.array(VenueCategorySchema).min(1).default(["cafe", "restaurant"]),
    transportMode: TransportModeSchema.default("driving"),
    maxVenues: z.number().finite().int().min(1).max(60).default(30),
    strategy: FairnessStrategySchema.default("weighted_normalized"),
  })
  .strict();

export const SocketLeaveRoomSchema = z.object({}).strict().default({});

export const RoomParticipantPresenceSchema = z.object({
  participantId: ParticipantIdSchema,
  connected: z.boolean(),
  lastSeenAt: z.number().int().nonnegative(),
});

export const GuestSessionResponseSchema = z.object({
  roomId: RoomIdSchema,
  inviteCode: InviteCodeSchema,
  participantId: ParticipantIdSchema,
  sessionToken: z.string().min(20),
  expiresAt: z.number().int().nonnegative(),
});

export const RoomDiscoveryConfigSchema = z.object({
  searchRadiusMeters: z.number().finite().int().min(250).max(10000),
  categories: z.array(VenueCategorySchema).min(1),
  transportMode: TransportModeSchema,
  maxVenues: z.number().finite().int().min(1).max(60),
});

export const RoomSnapshotSchema = z.object({
  id: RoomIdSchema,
  version: z.number().int().min(1),
  participants: z.array(ParticipantSchema),
  presence: z.array(RoomParticipantPresenceSchema),
  venues: z.array(VenueSchema),
  travelTimes: z.array(TravelTimeResultSchema),
  rankedVenues: z.array(RankedVenueSchema),
  eliminatedVenues: z.array(RankedVenueSchema),
  vetoedIds: z.array(VenueIdSchema),
  status: RoomStatusSchema,
  stale: z.boolean(),
  staleReason: z.string().nullable(),
  discoveryConfig: RoomDiscoveryConfigSchema.nullable(),
  lastSolverStrategy: FairnessStrategySchema.nullable(),
  warnings: z.array(z.string()),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const AiConfidenceSchema = z.enum(["high", "medium", "low"]);

export const AiVetoReasonCategorySchema = z.enum([
  "distance",
  "dietary",
  "budget",
  "atmosphere",
  "category",
  "other",
]);

export const AiPreferenceParseRequestSchema = z
  .object({
    rawConstraint: z
      .string()
      .trim()
      .min(2, "Please describe your preference in at least 2 characters.")
      .max(500, "Preference description must be 500 characters or fewer."),
  })
  .strict();

export const AiPreferenceParseResultSchema = z.object({
  parsedConstraint: ParsedConstraintSchema,
  hardConstraints: z.array(z.string().trim().min(1).max(160)).max(12),
  softPreferences: z.array(z.string().trim().min(1).max(160)).max(12),
  ambiguousFields: z.array(z.string().trim().min(1).max(80)).max(10),
  clarificationQuestions: z.array(z.string().trim().min(1).max(200)).max(5),
  confidence: AiConfidenceSchema,
  summary: z.string().trim().min(1).max(400),
  requiresConfirmation: z.literal(true),
});

export const AiVetoInterpretRequestSchema = z
  .object({
    venueId: VenueIdSchema,
    reason: z
      .string()
      .trim()
      .min(2, "Please provide a brief veto reason.")
      .max(300, "Veto reason must be 300 characters or fewer."),
  })
  .strict();

export const AiVetoInterpretationSchema = z.object({
  venueId: VenueIdSchema,
  reasonCategory: AiVetoReasonCategorySchema,
  summary: z.string().trim().min(1).max(300),
  suggestedAdjustment: z.string().trim().min(1).max(240).nullable(),
  advisoryOnly: z.literal(true),
});

export const AiMediatorChatRequestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, "Please enter a question for the Mediator.")
      .max(600, "Message must be 600 characters or fewer."),
    expectedRoomVersion: z.number().int().min(1).optional(),
  })
  .strict();

export const AiExplainChangeRequestSchema = z
  .object({
    previousTopVenueId: VenueIdSchema.nullable().optional(),
    vetoedVenueId: VenueIdSchema.nullable().optional(),
    expectedRoomVersion: z.number().int().min(1).optional(),
  })
  .strict();



