import {
  ParticipantIdSchema,
  VenueIdSchema,
  type FairnessSolveRequest,
  type FairnessSolveResponse,
  type Venue,
  type VetoRecord,
} from "@middleground/shared";
import { solveFairness } from "./engine";

export interface ApplyVetoInput {
  venueId: string;
  participantId?: string;
  reason?: string;
  timestamp?: number;
}

export interface ApplyVetoResult {
  vetoRecords: VetoRecord[];
  vetoedIds: string[];
  added: boolean;
}

/**
 * Adds a validated venue veto to the room's veto records idempotently.
 * Raw natural-language reasons are preserved for future AI interpretation
 * without affecting numerical solver weights.
 */
export function applyVeto(
  currentRecords: readonly VetoRecord[],
  input: ApplyVetoInput
): ApplyVetoResult {
  const venueId = VenueIdSchema.parse(input.venueId);
  const participantId =
    input.participantId !== undefined
      ? ParticipantIdSchema.parse(input.participantId)
      : undefined;
  const reason = input.reason?.trim() ? input.reason.trim() : undefined;

  const alreadyVetoed = currentRecords.some((record) => record.venueId === venueId);
  if (alreadyVetoed) {
    return {
      vetoRecords: [...currentRecords],
      vetoedIds: Array.from(new Set(currentRecords.map((r) => r.venueId))),
      added: false,
    };
  }

  const nextRecord: VetoRecord = {
    venueId,
    ...(participantId ? { participantId } : {}),
    ...(reason ? { reason } : {}),
    createdAt: input.timestamp ?? Date.now(),
  };

  const vetoRecords = [...currentRecords, nextRecord];
  return {
    vetoRecords,
    vetoedIds: Array.from(new Set(vetoRecords.map((r) => r.venueId))),
    added: true,
  };
}

export function filterVetoedVenues(
  venues: readonly Venue[],
  vetoedIds: readonly string[]
): { eligibleCandidates: Venue[]; vetoedVenues: Venue[] } {
  const vetoSet = new Set(vetoedIds.map((id) => id.trim()));
  const eligibleCandidates: Venue[] = [];
  const vetoedVenues: Venue[] = [];

  for (const venue of venues) {
    if (vetoSet.has(venue.id)) {
      vetoedVenues.push(venue);
    } else {
      eligibleCandidates.push(venue);
    }
  }

  return { eligibleCandidates, vetoedVenues };
}

export interface ReoptimizeAfterVetoResult {
  vetoRecords: VetoRecord[];
  vetoedIds: string[];
  added: boolean;
  solution: FairnessSolveResponse;
  message: string;
}

/**
 * Applies a veto, excludes all vetoed venues, and re-runs the fairness solver
 * on the remaining eligible candidates.
 */
export function reoptimizeAfterVeto(
  request: FairnessSolveRequest,
  currentRecords: readonly VetoRecord[],
  vetoInput: ApplyVetoInput
): ReoptimizeAfterVetoResult {
  const baseRecords: VetoRecord[] = [...currentRecords];
  for (const id of request.vetoedIds ?? []) {
    if (!baseRecords.some((r) => r.venueId === id)) {
      baseRecords.push({ venueId: VenueIdSchema.parse(id), createdAt: Date.now() });
    }
  }

  const vetoResult = applyVeto(baseRecords, vetoInput);
  const solution = solveFairness({
    ...request,
    vetoedIds: vetoResult.vetoedIds,
  });

  const message =
    solution.rankedVenues.length === 0
      ? "All candidate venues are vetoed or ineligible. Adjust constraints or clear vetoes to find new options."
      : `Excluded ${vetoResult.vetoedIds.length} vetoed venue(s) and re-ranked ${solution.rankedVenues.length} eligible candidate(s).`;

  return {
    vetoRecords: vetoResult.vetoRecords,
    vetoedIds: vetoResult.vetoedIds,
    added: vetoResult.added,
    solution,
    message,
  };
}
