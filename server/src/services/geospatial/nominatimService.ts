import {
  LatitudeSchema,
  LongitudeSchema,
  type GeocodeCandidate,
  type GeocodeResponse,
} from "@middleground/shared";
import { env } from "../../config/env";
import { TtlCache } from "./cache";
import { fetchJsonWithTimeout, type FetchLike } from "./httpClient";
import { createProviderThrottle, type ProviderThrottle } from "./throttle";

export const NOMINATIM_ATTRIBUTION = "© OpenStreetMap contributors (via Nominatim)";
const NOMINATIM_TTL_MS = 1000 * 60 * 60; // 1 hour
const NOMINATIM_MIN_INTERVAL_MS = 1100; // Strictly respect 1 req/sec policy

interface RawNominatimItem {
  osm_id?: number | string;
  osm_type?: string;
  lat?: string;
  lon?: string;
  display_name?: string;
  type?: string;
  importance?: number;
  address?: Record<string, string>;
}

export interface GeocodeOptions {
  query: string;
  cityBias?: string;
  manualLat?: number;
  manualLng?: number;
}

export interface NominatimServiceDeps {
  baseUrl?: string;
  userAgent?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  cache?: TtlCache<Omit<GeocodeResponse, "cached">>;
  throttle?: ProviderThrottle;
}

function normalizeQuery(query: string, cityBias?: string): string {
  const base = query.trim().replace(/\s+/g, " ");
  if (cityBias && !base.toLowerCase().includes(cityBias.toLowerCase())) {
    return `${base}, ${cityBias.trim()}`;
  }
  return base;
}

function parseCandidate(raw: unknown): GeocodeCandidate | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as RawNominatimItem;
  const lat = Number(item.lat);
  const lng = Number(item.lon);

  if (!LatitudeSchema.safeParse(lat).success || !LongitudeSchema.safeParse(lng).success) {
    return null;
  }

  if (typeof item.display_name !== "string" || !item.display_name.trim()) {
    return null;
  }

  const address: Record<string, string> = {};
  if (item.address && typeof item.address === "object") {
    for (const [k, v] of Object.entries(item.address)) {
      if (typeof v === "string") address[k] = v;
    }
  }

  return {
    lat,
    lng,
    displayName: item.display_name.trim(),
    osmId:
      item.osm_id !== undefined ? `${item.osm_type ?? "osm"}-${String(item.osm_id)}` : null,
    type: typeof item.type === "string" ? item.type : null,
    importance: typeof item.importance === "number" && Number.isFinite(item.importance)
      ? item.importance
      : null,
    address,
  };
}

function isAmbiguous(candidates: GeocodeCandidate[]): boolean {
  if (candidates.length < 2) return false;
  const top = candidates[0].importance;
  const second = candidates[1].importance;
  if (top === null || second === null) return true;
  // If second result is within 0.05 importance of top result, surface ambiguity explicitly.
  return Math.abs(top - second) < 0.05;
}

export function createNominatimGeocoder(deps: NominatimServiceDeps = {}) {
  const baseUrl = (deps.baseUrl ?? env.nominatimBaseUrl).replace(/\/+$/, "");
  const userAgent = deps.userAgent ?? env.nominatimUserAgent;
  const timeoutMs = deps.timeoutMs ?? env.geoRequestTimeoutMs;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const cache = deps.cache ?? new TtlCache<Omit<GeocodeResponse, "cached">>(NOMINATIM_TTL_MS);
  const throttle = deps.throttle ?? createProviderThrottle(NOMINATIM_MIN_INTERVAL_MS);

  async function geocode(options: GeocodeOptions): Promise<GeocodeResponse> {
    const { manualLat, manualLng, cityBias = "Bengaluru" } = options;

    // Support manual coordinates so users don't need to provide precise addresses.
    if (manualLat !== undefined && manualLng !== undefined) {
      LatitudeSchema.parse(manualLat);
      LongitudeSchema.parse(manualLng);
      const candidate: GeocodeCandidate = {
        lat: manualLat,
        lng: manualLng,
        displayName: options.query.trim() || `${manualLat.toFixed(4)}, ${manualLng.toFixed(4)}`,
        osmId: null,
        type: "manual",
        importance: null,
        address: {},
      };
      return {
        status: "ok",
        query: options.query,
        result: candidate,
        candidates: [candidate],
        attribution: "Manual coordinates supplied by user",
        cached: false,
      };
    }

    const normalizedQuery = normalizeQuery(options.query, cityBias);
    const cacheKey = `nominatim:${normalizedQuery.toLowerCase()}`;

    const { value, cached } = await cache.getOrFetch(cacheKey, async () => {
      const params = new URLSearchParams({
        q: normalizedQuery,
        format: "jsonv2",
        addressdetails: "1",
        limit: "5",
        countrycodes: "in",
      });

      const url = `${baseUrl}/search?${params.toString()}`;
      const raw = await throttle(() =>
        fetchJsonWithTimeout(
          "nominatim",
          url,
          {
            method: "GET",
            headers: {
              Accept: "application/json",
              "User-Agent": userAgent,
            },
          },
          timeoutMs,
          fetchImpl
        )
      );

      if (!Array.isArray(raw)) {
        return {
          status: "not_found" as const,
          query: normalizedQuery,
          result: null,
          candidates: [],
          attribution: NOMINATIM_ATTRIBUTION,
        };
      }

      const candidates = raw
        .map(parseCandidate)
        .filter((c): c is GeocodeCandidate => c !== null);

      if (candidates.length === 0) {
        return {
          status: "not_found" as const,
          query: normalizedQuery,
          result: null,
          candidates: [],
          attribution: NOMINATIM_ATTRIBUTION,
        };
      }

      if (isAmbiguous(candidates)) {
        return {
          status: "ambiguous" as const,
          query: normalizedQuery,
          result: null,
          candidates,
          attribution: NOMINATIM_ATTRIBUTION,
        };
      }

      return {
        status: "ok" as const,
        query: normalizedQuery,
        result: candidates[0],
        candidates,
        attribution: NOMINATIM_ATTRIBUTION,
      };
    });

    return { ...value, cached };
  }

  return { geocode, cache };
}
