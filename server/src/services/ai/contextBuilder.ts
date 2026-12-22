import type { RoomSnapshot } from "@middleground/shared";

/**
 * Builds the minimal, sanitized room context sent to Gemini.
 * Never includes session tokens, token hashes, invite codes, or internal credentials.
 */
export function buildMediatorRoomContext(room: RoomSnapshot): {
  contextJson: string;
  groundedSources: string[];
} {
  const sources = new Set<string>(["deterministic-fairness-solver"]);

  for (const venue of room.venues) {
    sources.add(`venue:${venue.dataSource}`);
  }
  for (const t of room.travelTimes) {
    sources.add(`routing:${t.source}`);
  }

  const sanitized = {
    roomId: room.id,
    roomVersion: room.version,
    status: room.status,
    stale: room.stale,
    staleReason: room.staleReason,
    solverStrategy: room.lastSolverStrategy,
    vetoedVenueIds: room.vetoedIds,
    warnings: room.warnings.slice(0, 5),
    participants: room.participants.map((p) => ({
      id: p.id,
      name: p.name,
      rawConstraint: p.rawConstraint,
      parsedConstraint: p.parsedConstraint,
    })),
    topRankedVenues: room.rankedVenues.slice(0, 6).map((r, index) => ({
      rank: index + 1,
      venueId: r.venue.id,
      name: r.venue.name,
      category: r.venue.category,
      tags: r.venue.tags,
      priceLevel: r.venue.priceLevel,
      dataSource: r.venue.dataSource,
      fairnessScore: r.fairnessScore,
      optimizationCost: r.optimizationCost,
      averageTravelMinutes: r.averageTravelMinutes,
      maximumTravelMinutes: r.maximumTravelMinutes,
      minimumTravelMinutes: r.minimumTravelMinutes,
      travelTimeGap: r.travelTimeGap,
      maxRegretMinutes: r.maxRegretMinutes,
      preferencePenalty: r.preferencePenalty,
      unknownMetadataCount: r.preferencePenaltyBreakdown.unknownMetadataCount,
      softPreferenceNotes: r.preferencePenaltyBreakdown.softPreferenceNotes.slice(0, 4),
      explanation: r.explanation,
      travelTimes: r.travelTimeBreakdown.map((b) => ({
        participant: b.participantName,
        durationMinutes: b.durationMinutes,
        distanceMeters: b.distanceMeters,
        reachable: b.reachable,
        source: b.source,
        regretMinutes: b.regretMinutes,
      })),
    })),
    eliminatedVenues: room.eliminatedVenues.slice(0, 5).map((e) => ({
      venueId: e.venue.id,
      name: e.venue.name,
      reasons: e.eliminationReasons,
    })),
  };

  return {
    contextJson: JSON.stringify(sanitized, null, 2),
    groundedSources: Array.from(sources).sort(),
  };
}
