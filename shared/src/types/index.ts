export interface ParsedConstraint {
  dietary: string[];
  maxBudgetINR: number | null;
  vibeAvoid: string[];
  vibePrefer: string[];
  maxTravelMinutes: number | null;
}

export interface Participant {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color: string;
  rawConstraint: string;
  parsedConstraint: ParsedConstraint | null;
}

export type VenueDataSource = "overpass" | "cache" | "demo";

export interface Venue {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
  address: string | null;
  priceLevel: number | null;
  dataSource: VenueDataSource;
}

export type TravelTimeSource = "osrm" | "estimated" | "demo";

export interface TravelTimeResult {
  participantId: string;
  venueId: string;
  durationMinutes: number | null;
  distanceMeters: number | null;
  source: TravelTimeSource;
  reachable: boolean;
}

export interface ParticipantTravelBreakdown {
  participantId: string;
  participantName: string;
  durationMinutes: number | null;
  distanceMeters: number | null;
  reachable: boolean;
  source: TravelTimeSource | "missing";
  regretMinutes: number | null;
}

export interface PreferencePenaltyBreakdown {
  dietaryPenalty: number;
  budgetPenalty: number;
  vibeAvoidPenalty: number;
  vibePreferPenalty: number;
  maxTravelPenalty: number;
  uncertaintyPenalty: number;
  unknownMetadataCount: number;
  hardConstraintViolations: string[];
  softPreferenceNotes: string[];
}

export interface NormalizedScoreComponents {
  average: number;
  max: number;
  gap: number;
  regret: number;
  preferencePenalty: number;
}

export interface VenueDataProvenance {
  venueSource: VenueDataSource;
  travelTimeSources: TravelTimeSource[];
  missingTravelTimeCount: number;
  unreachableParticipantCount: number;
  unknownPreferenceChecks: number;
}

export interface RankedVenue {
  venue: Venue;
  eligible: boolean;
  eliminationReasons: string[];
  travelTimes: TravelTimeResult[];
  travelTimeBreakdown: ParticipantTravelBreakdown[];
  averageTravelMinutes: number | null;
  maximumTravelMinutes: number | null;
  minimumTravelMinutes: number | null;
  travelTimeGap: number | null;
  maxRegretMinutes: number | null;
  averageRegretMinutes: number | null;
  preferencePenalty: number;
  preferencePenaltyBreakdown: PreferencePenaltyBreakdown;
  normalizedComponents: NormalizedScoreComponents | null;
  optimizationCost: number;
  fairnessScore: number | null;
  dataProvenance: VenueDataProvenance;
  explanation: string;
}

export type FairnessStrategy =
  | "weighted_normalized"
  | "minimax"
  | "regret_lexicographic";

export interface VetoRecord {
  venueId: string;
  participantId?: string;
  reason?: string;
  createdAt: number;
}

export interface FairnessSolveRequest {
  participants: Participant[];
  venues: Venue[];
  travelTimes: TravelTimeResult[];
  vetoedIds?: string[];
  strategy?: FairnessStrategy;
}

export interface FairnessSolveResponse {
  strategy: FairnessStrategy;
  rankedVenues: RankedVenue[];
  eliminatedVenues: RankedVenue[];
  warnings: string[];
  metadata: {
    participantCount: number;
    candidateVenueCount: number;
    eligibleVenueCount: number;
    vetoedCount: number;
    solverVersion: string;
  };
}

export type RoomStatus = "idle" | "solving" | "mediating";

export interface RoomState {
  id: string;
  users: Participant[];
  venues: RankedVenue[];
  vetoedIds: string[];
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
}

export interface HealthResponse {
  status: "ok";
  service: "middleground-api";
  timestamp: number;
}

export type VenueCategory = "cafe" | "restaurant";

export type TransportMode = "driving";

export interface GeocodeCandidate {
  lat: number;
  lng: number;
  displayName: string;
  osmId: string | null;
  type: string | null;
  importance: number | null;
  address: Record<string, string>;
}

export interface GeocodeResponse {
  status: "ok" | "ambiguous" | "not_found";
  query: string;
  result: GeocodeCandidate | null;
  candidates: GeocodeCandidate[];
  attribution: string;
  cached: boolean;
}

export interface RoutingFailureRecord {
  participantId: string;
  venueId: string;
  reason: string;
}

export interface ProviderMetadata {
  venueProvider: "overpass";
  routingProvider: "osrm";
  geocodingProvider: "nominatim";
  overpassAttribution: string;
  osrmTransportMode: TransportMode;
  venueCacheHit: boolean;
  routingBatchCount: number;
  routingFailedBatchCount: number;
  searchRadiusMeters: number;
  searchAnchors: Array<{ lat: number; lng: number }>;
}

export interface GeospatialDiscoverRequest {
  participants: Participant[];
  searchRadiusMeters?: number;
  categories?: VenueCategory[];
  transportMode?: TransportMode;
  maxVenues?: number;
}

export interface GeospatialDiscoverResponse {
  venues: Venue[];
  travelTimes: TravelTimeResult[];
  failedRoutePairs: RoutingFailureRecord[];
  incompleteData: boolean;
  warnings: string[];
  providerMetadata: ProviderMetadata;
  dataProvenance: {
    venueSources: VenueDataSource[];
    travelTimeSources: TravelTimeSource[];
    discoveredVenueCount: number;
    confirmedUnreachableCount: number;
    failedRouteCount: number;
  };
}

export interface GeospatialSolveRequest extends GeospatialDiscoverRequest {
  vetoedIds?: string[];
  strategy?: FairnessStrategy;
}

export interface GeospatialSolveResponse {
  discovery: GeospatialDiscoverResponse;
  solution: FairnessSolveResponse;
}

export interface GuestSessionResponse {
  roomId: string;
  inviteCode: string;
  participantId: string;
  sessionToken: string;
  expiresAt: number;
}

export interface RoomParticipantPresence {
  participantId: string;
  connected: boolean;
  lastSeenAt: number;
}

export interface RoomDiscoveryConfig {
  searchRadiusMeters: number;
  categories: VenueCategory[];
  transportMode: TransportMode;
  maxVenues: number;
}

export interface RoomSnapshot {
  id: string;
  version: number;
  participants: Participant[];
  presence: RoomParticipantPresence[];
  venues: Venue[];
  travelTimes: TravelTimeResult[];
  rankedVenues: RankedVenue[];
  eliminatedVenues: RankedVenue[];
  vetoedIds: string[];
  status: RoomStatus;
  stale: boolean;
  staleReason: string | null;
  discoveryConfig: RoomDiscoveryConfig | null;
  lastSolverStrategy: FairnessStrategy | null;
  warnings: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CreateRoomRequest {
  name: string;
  lat: number;
  lng: number;
  rawConstraint?: string;
}

export interface JoinRoomRequest {
  inviteCode: string;
  name: string;
  lat: number;
  lng: number;
  rawConstraint?: string;
}

export interface RoomAuthResponse {
  session: GuestSessionResponse;
  room: RoomSnapshot;
}

export interface UpdatePreferencesRequest {
  rawConstraint: string;
  parsedConstraint: ParsedConstraint | null;
}

export interface VetoVenueRequest {
  venueId: string;
  reason?: string;
}

export interface RoomDiscoverAndSolveRequest {
  searchRadiusMeters?: number;
  categories?: VenueCategory[];
  transportMode?: TransportMode;
  maxVenues?: number;
  strategy?: FairnessStrategy;
}

export interface SocketErrorPayload {
  code: string;
  message: string;
  roomId?: string;
}

export type SocketAck<T = RoomSnapshot> =
  | { ok: true; data: T }
  | { ok: false; error: SocketErrorPayload };

export interface RoomParticipantJoinedEvent {
  roomId: string;
  version: number;
  participant: Participant;
  presence: RoomParticipantPresence;
}

export interface RoomParticipantLeftEvent {
  roomId: string;
  version: number;
  participantId: string;
}

export interface RoomPresenceEvent {
  roomId: string;
  version: number;
  presence: RoomParticipantPresence[];
}

export type AiConfidence = "high" | "medium" | "low";

export type AiVetoReasonCategory =
  | "distance"
  | "dietary"
  | "budget"
  | "atmosphere"
  | "category"
  | "other";

export interface AiStatusResponse {
  configured: boolean;
  model: string;
  status: "available" | "unavailable";
}

export interface AiPreferenceParseRequest {
  rawConstraint: string;
}

export interface AiPreferenceParseResult {
  parsedConstraint: ParsedConstraint;
  hardConstraints: string[];
  softPreferences: string[];
  ambiguousFields: string[];
  clarificationQuestions: string[];
  confidence: AiConfidence;
  summary: string;
  requiresConfirmation: true;
}

export interface AiVetoInterpretRequest {
  venueId: string;
  reason: string;
}

export interface AiVetoInterpretation {
  venueId: string;
  reasonCategory: AiVetoReasonCategory;
  summary: string;
  suggestedAdjustment: string | null;
  advisoryOnly: true;
}

export interface AiMediatorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  roomVersion: number;
  createdAt: number;
  groundedSources: string[];
  suggestedActions: string[];
}

export interface AiMediatorChatRequest {
  message: string;
  expectedRoomVersion?: number;
}

export interface AiMediatorChatResponse {
  reply: AiMediatorMessage;
  roomVersion: number;
  staleContextWarning: string | null;
  model: string;
}

export interface AiExplainChangeRequest {
  previousTopVenueId?: string | null;
  vetoedVenueId?: string | null;
  expectedRoomVersion?: number;
}

export interface AiExplainChangeResponse {
  explanation: string;
  roomVersion: number;
  groundedSources: string[];
  suggestedActions: string[];
  model: string;
}



