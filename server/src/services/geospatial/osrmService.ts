import type {
  Participant,
  RoutingFailureRecord,
  TransportMode,
  TravelTimeResult,
  Venue,
} from "@middleground/shared";
import { env } from "../../config/env";
import { TtlCache } from "./cache";
import { fetchJsonWithTimeout, ProviderRequestError, type FetchLike } from "./httpClient";
import { createProviderThrottle, type ProviderThrottle } from "./throttle";

const OSRM_TTL_MS = 1000 * 60 * 10; // 10 minutes
const OSRM_MIN_INTERVAL_MS = 250;
const DEFAULT_DESTINATIONS_PER_BATCH = 25;

interface RawOsrmTableResponse {
  code?: string;
  durations?: Array<Array<number | null>>;
  distances?: Array<Array<number | null>>;
}

export interface OsrmRoutingResult {
  travelTimes: TravelTimeResult[];
  failedRoutePairs: RoutingFailureRecord[];
  batchCount: number;
  failedBatchCount: number;
  warnings: string[];
}

export interface OsrmServiceDeps {
  baseUrl?: string;
  timeoutMs?: number;
  destinationsPerBatch?: number;
  fetchImpl?: FetchLike;
  cache?: TtlCache<{ travelTimes: TravelTimeResult[]; warnings: string[] }>;
  throttle?: ProviderThrottle;
}

const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function createOsrmRoutingService(deps: OsrmServiceDeps = {}) {
  const baseUrl = (deps.baseUrl ?? env.osrmBaseUrl).replace(/\/+$/, "");
  const timeoutMs = deps.timeoutMs ?? env.geoRequestTimeoutMs;
  const destinationsPerBatch = deps.destinationsPerBatch ?? DEFAULT_DESTINATIONS_PER_BATCH;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const cache =
    deps.cache ??
    new TtlCache<{ travelTimes: TravelTimeResult[]; warnings: string[] }>(OSRM_TTL_MS);
  const throttle = deps.throttle ?? createProviderThrottle(OSRM_MIN_INTERVAL_MS);

  async function calculateTravelTimes(params: {
    participants: readonly Participant[];
    venues: readonly Venue[];
    transportMode: TransportMode;
  }): Promise<OsrmRoutingResult> {
    const { participants, venues, transportMode } = params;

    if (participants.length === 0 || venues.length === 0) {
      return {
        travelTimes: [],
        failedRoutePairs: [],
        batchCount: 0,
        failedBatchCount: 0,
        warnings: [],
      };
    }

    const batches = chunkArray(venues, destinationsPerBatch);
    const travelTimes: TravelTimeResult[] = [];
    const failedRoutePairs: RoutingFailureRecord[] = [];
    const warnings: string[] = [];
    let failedBatchCount = 0;

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
      const venueBatch = batches[batchIndex];
      // IMPORTANT: OSRM requires longitude,latitude coordinate ordering.
      const sourceCoords = participants.map((p) => `${p.lng},${p.lat}`);
      const destCoords = venueBatch.map((v) => `${v.lng},${v.lat}`);
      const allCoords = [...sourceCoords, ...destCoords].join(";");

      const sourceIndices = participants.map((_, i) => i).join(";");
      const destIndices = venueBatch.map((_, i) => participants.length + i).join(";");
      const cacheKey = `osrm:${transportMode}:${allCoords}`;

      try {
        const { value } = await cache.getOrFetch(cacheKey, async () => {
          const url = `${baseUrl}/table/v1/${transportMode}/${allCoords}?sources=${sourceIndices}&destinations=${destIndices}&annotations=duration,distance`;

          const raw = await throttle(() =>
            fetchJsonWithTimeout(
              "osrm",
              url,
              {
                method: "GET",
                headers: { Accept: "application/json" },
              },
              timeoutMs,
              fetchImpl
            )
          );

          const data = raw as RawOsrmTableResponse;
          if (!data || data.code !== "Ok" || !Array.isArray(data.durations)) {
            throw new ProviderRequestError(
              "osrm",
              `Unexpected OSRM table response (code: ${String(data?.code ?? "unknown")}).`
            );
          }

          if (data.durations.length !== participants.length) {
            throw new ProviderRequestError(
              "osrm",
              `OSRM durations matrix row count mismatch (expected ${participants.length}, got ${data.durations.length}).`
            );
          }

          const batchResults: TravelTimeResult[] = [];
          const batchWarnings: string[] = [];

          for (let pIdx = 0; pIdx < participants.length; pIdx += 1) {
            const participant = participants[pIdx];
            const durationRow = data.durations[pIdx];
            const distanceRow = Array.isArray(data.distances?.[pIdx])
              ? data.distances![pIdx]
              : undefined;

            if (!Array.isArray(durationRow) || durationRow.length !== venueBatch.length) {
              throw new ProviderRequestError(
                "osrm",
                `OSRM durations matrix column count mismatch for participant "${participant.id}".`
              );
            }

            for (let vIdx = 0; vIdx < venueBatch.length; vIdx += 1) {
              const venue = venueBatch[vIdx];
              const rawSeconds = durationRow[vIdx];
              const rawMeters = distanceRow ? distanceRow[vIdx] : null;

              if (rawSeconds === null || rawSeconds === undefined) {
                // Confirmed unreachable route returned by OSRM (distinct from request failure).
                batchResults.push({
                  participantId: participant.id,
                  venueId: venue.id,
                  durationMinutes: null,
                  distanceMeters: null,
                  source: "osrm",
                  reachable: false,
                });
                continue;
              }

              if (!Number.isFinite(rawSeconds) || rawSeconds < 0) {
                batchWarnings.push(
                  `Invalid duration returned for ${participant.id} -> ${venue.id}.`
                );
                continue;
              }

              const distanceMeters =
                typeof rawMeters === "number" && Number.isFinite(rawMeters) && rawMeters >= 0
                  ? Math.round(rawMeters)
                  : null;

              batchResults.push({
                participantId: participant.id,
                venueId: venue.id,
                durationMinutes: round(rawSeconds / 60, 2),
                distanceMeters,
                source: "osrm",
                reachable: true,
              });
            }
          }

          return { travelTimes: batchResults, warnings: batchWarnings };
        });

        travelTimes.push(...value.travelTimes);
        warnings.push(...value.warnings);
      } catch (err) {
        // Provider failure -> record as UNKNOWN failed pairs, NOT confirmed unreachable!
        failedBatchCount += 1;
        const reason = err instanceof Error ? err.message : "OSRM routing batch failed.";
        warnings.push(`Routing batch ${batchIndex + 1}/${batches.length} failed: ${reason}`);

        for (const participant of participants) {
          for (const venue of venueBatch) {
            failedRoutePairs.push({
              participantId: participant.id,
              venueId: venue.id,
              reason,
            });
          }
        }
      }
    }

    return {
      travelTimes,
      failedRoutePairs,
      batchCount: batches.length,
      failedBatchCount,
      warnings,
    };
  }

  return { calculateTravelTimes, cache };
}
