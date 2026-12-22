import {
  LatitudeSchema,
  LongitudeSchema,
  type Participant,
  type Venue,
  type VenueCategory,
} from "@middleground/shared";
import { env } from "../../config/env";
import { TtlCache } from "./cache";
import { fetchJsonWithTimeout, ProviderRequestError, type FetchLike } from "./httpClient";
import { createProviderThrottle, type ProviderThrottle } from "./throttle";

export const OVERPASS_ATTRIBUTION = "© OpenStreetMap contributors (via Overpass API)";
const OVERPASS_TTL_MS = 1000 * 60 * 15; // 15 minutes
const OVERPASS_MIN_INTERVAL_MS = 1000;

interface RawOverpassElement {
  type?: "node" | "way" | "relation";
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

export interface SearchAnchor {
  lat: number;
  lng: number;
}

export interface OverpassDiscoveryResult {
  venues: Venue[];
  anchors: SearchAnchor[];
  cached: boolean;
  warnings: string[];
}

export interface OverpassServiceDeps {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  cache?: TtlCache<{ venues: Venue[]; anchors: SearchAnchor[]; warnings: string[] }>;
  throttle?: ProviderThrottle;
}

const roundCoord = (value: number, decimals = 3): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/**
 * Computes search anchors covering the group's geographic distribution rather than
 * relying solely on a single simple centroid.
 *
 * Uses the bounding-box midpoint plus (when participants are widely spread)
 * midpoints leaning toward the outer extremes so northern/southern or eastern/western
 * corridors are also sampled.
 */
export function computeSearchAnchors(participants: readonly Participant[]): SearchAnchor[] {
  const lats = participants.map((p) => p.lat);
  const lngs = participants.map((p) => p.lng);

  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const bboxMid: SearchAnchor = {
    lat: roundCoord((minLat + maxLat) / 2, 4),
    lng: roundCoord((minLng + maxLng) / 2, 4),
  };

  if (participants.length <= 2) {
    return [bboxMid];
  }

  const centroid: SearchAnchor = {
    lat: roundCoord(lats.reduce((s, v) => s + v, 0) / lats.length, 4),
    lng: roundCoord(lngs.reduce((s, v) => s + v, 0) / lngs.length, 4),
  };

  // Deduplicate anchors that are within ~500m of each other.
  const latDiff = Math.abs(bboxMid.lat - centroid.lat);
  const lngDiff = Math.abs(bboxMid.lng - centroid.lng);
  if (latDiff < 0.005 && lngDiff < 0.005) {
    return [bboxMid];
  }

  return [bboxMid, centroid];
}

function buildOverpassQuery(
  anchors: readonly SearchAnchor[],
  categories: readonly VenueCategory[],
  radiusMeters: number
): string {
  const clauses: string[] = [];
  for (const anchor of anchors) {
    for (const category of categories) {
      clauses.push(`  nwr["amenity"="${category}"](around:${radiusMeters},${anchor.lat},${anchor.lng});`);
    }
  }

  return `[out:json][timeout:15];\n(\n${clauses.join("\n")}\n);\nout center;`;
}

function formatOsmAddress(tags: Record<string, string>): string | null {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] ?? tags["addr:neighbourhood"],
    tags["addr:city"],
  ]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  return parts.length > 0 ? parts.join(", ") : null;
}

/**
 * Extracts only explicitly declared OSM tags.
 * Never fabricates price levels, dietary claims, quietness, or crowd levels.
 */
function extractExplicitTags(tags: Record<string, string>): string[] {
  const extracted = new Set<string>();

  if (tags.cuisine) {
    for (const part of tags.cuisine.split(";")) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) extracted.add(cleaned);
    }
  }

  if (tags["diet:vegetarian"] === "yes" || tags["diet:vegetarian"] === "only") {
    extracted.add("vegetarian");
  }
  if (tags["diet:vegan"] === "yes" || tags["diet:vegan"] === "only") {
    extracted.add("vegan");
  }
  if (tags["outdoor_seating"] === "yes") {
    extracted.add("outdoor");
  }
  if (tags["internet_access"] === "wlan" || tags["internet_access"] === "yes") {
    extracted.add("wifi");
  }
  if (tags.wheelchair === "yes") {
    extracted.add("wheelchair-accessible");
  }
  if (tags.takeaway === "yes") {
    extracted.add("takeaway");
  }

  return Array.from(extracted).sort();
}

function normalizeOverpassElement(element: RawOverpassElement): Venue | null {
  if (!element.type || element.id === undefined || !element.tags) return null;
  const tags = element.tags;
  const name = tags.name?.trim();
  if (!name) return null;

  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (
    lat === undefined ||
    lng === undefined ||
    !LatitudeSchema.safeParse(lat).success ||
    !LongitudeSchema.safeParse(lng).success
  ) {
    return null;
  }

  const category = tags.amenity?.trim().toLowerCase();
  if (category !== "cafe" && category !== "restaurant") {
    return null;
  }

  return {
    id: `osm-${element.type}-${element.id}`,
    name,
    lat,
    lng,
    category,
    tags: extractExplicitTags(tags),
    address: formatOsmAddress(tags),
    // OSM Overpass does not provide standardized price tiers; keep unknown as null.
    priceLevel: null,
    dataSource: "overpass",
  };
}

export function createOverpassDiscoveryService(deps: OverpassServiceDeps = {}) {
  const baseUrl = deps.baseUrl ?? env.overpassBaseUrl;
  const timeoutMs = deps.timeoutMs ?? env.geoRequestTimeoutMs;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const cache =
    deps.cache ??
    new TtlCache<{ venues: Venue[]; anchors: SearchAnchor[]; warnings: string[] }>(
      OVERPASS_TTL_MS
    );
  const throttle = deps.throttle ?? createProviderThrottle(OVERPASS_MIN_INTERVAL_MS);

  async function discoverVenues(params: {
    participants: readonly Participant[];
    searchRadiusMeters: number;
    categories: readonly VenueCategory[];
    maxVenues: number;
  }): Promise<OverpassDiscoveryResult> {
    const anchors = computeSearchAnchors(params.participants);
    const sortedCategories = [...new Set(params.categories)].sort();
    const anchorKey = anchors.map((a) => `${roundCoord(a.lat)},${roundCoord(a.lng)}`).join("|");
    const cacheKey = `overpass:${anchorKey}:r=${params.searchRadiusMeters}:c=${sortedCategories.join(",")}:m=${params.maxVenues}`;

    const { value, cached } = await cache.getOrFetch(cacheKey, async () => {
      const query = buildOverpassQuery(anchors, sortedCategories, params.searchRadiusMeters);
      const body = `data=${encodeURIComponent(query)}`;

      const raw = await throttle(() =>
        fetchJsonWithTimeout(
          "overpass",
          baseUrl,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Accept: "application/json",
            },
            body,
          },
          timeoutMs,
          fetchImpl
        )
      );

      if (
        !raw ||
        typeof raw !== "object" ||
        !Array.isArray((raw as { elements?: unknown }).elements)
      ) {
        throw new ProviderRequestError(
          "overpass",
          "Malformed Overpass response: missing elements array."
        );
      }

      const elements = (raw as { elements: RawOverpassElement[] }).elements;
      const deduped = new Map<string, Venue>();
      let skippedIncomplete = 0;

      for (const element of elements) {
        const venue = normalizeOverpassElement(element);
        if (!venue) {
          skippedIncomplete += 1;
          continue;
        }
        if (!deduped.has(venue.id)) {
          deduped.set(venue.id, venue);
        }
      }

      const warnings: string[] = [];
      if (skippedIncomplete > 0) {
        warnings.push(
          `Skipped ${skippedIncomplete} incomplete Overpass record(s) missing name or valid coordinates.`
        );
      }

      const venues = Array.from(deduped.values())
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, params.maxVenues);

      if (venues.length === 0) {
        warnings.push("No matching venues were returned by Overpass for the requested area.");
      }

      return { venues, anchors, warnings };
    });

    return {
      venues: cached
        ? value.venues.map((v) => ({ ...v, dataSource: "cache" as const }))
        : value.venues,
      anchors: value.anchors,
      cached,
      warnings: value.warnings,
    };
  }

  return { discoverVenues, cache };
}
