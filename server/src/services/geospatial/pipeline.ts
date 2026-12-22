import type {
  GeospatialDiscoverRequest,
  GeospatialDiscoverResponse,
  GeospatialSolveRequest,
  GeospatialSolveResponse,
  TravelTimeSource,
  VenueDataSource,
} from "@middleground/shared";
import { solveFairness } from "../../fairness";
import {
  createNominatimGeocoder,
  type NominatimServiceDeps,
} from "./nominatimService";
import {
  createOsrmRoutingService,
  type OsrmServiceDeps,
} from "./osrmService";
import {
  createOverpassDiscoveryService,
  OVERPASS_ATTRIBUTION,
  type OverpassServiceDeps,
} from "./overpassService";

export interface GeospatialPipelineDeps {
  nominatim?: NominatimServiceDeps;
  overpass?: OverpassServiceDeps;
  osrm?: OsrmServiceDeps;
}

export function createGeospatialPipeline(deps: GeospatialPipelineDeps = {}) {
  const geocoder = createNominatimGeocoder(deps.nominatim);
  const overpass = createOverpassDiscoveryService(deps.overpass);
  const osrm = createOsrmRoutingService(deps.osrm);

  async function discover(
    request: GeospatialDiscoverRequest
  ): Promise<GeospatialDiscoverResponse> {
    const searchRadiusMeters = request.searchRadiusMeters ?? 3000;
    const categories = request.categories ?? ["cafe", "restaurant"];
    const transportMode = request.transportMode ?? "driving";
    const maxVenues = request.maxVenues ?? 30;

    const discovery = await overpass.discoverVenues({
      participants: request.participants,
      searchRadiusMeters,
      categories,
      maxVenues,
    });

    const routing = await osrm.calculateTravelTimes({
      participants: request.participants,
      venues: discovery.venues,
      transportMode,
    });

    const venueSources = Array.from(
      new Set<VenueDataSource>(discovery.venues.map((v) => v.dataSource))
    ).sort();
    const travelTimeSources = Array.from(
      new Set<TravelTimeSource>(routing.travelTimes.map((t) => t.source))
    ).sort();

    const confirmedUnreachableCount = routing.travelTimes.filter((t) => !t.reachable).length;
    const failedRouteCount = routing.failedRoutePairs.length;
    const warnings = [...discovery.warnings, ...routing.warnings];

    if (failedRouteCount > 0) {
      warnings.push(
        `${failedRouteCount} route pair(s) failed due to provider errors and are marked as unknown (not unreachable).`
      );
    }

    const incompleteData =
      failedRouteCount > 0 ||
      discovery.venues.length === 0 ||
      routing.failedBatchCount > 0;

    return {
      venues: discovery.venues,
      travelTimes: routing.travelTimes,
      failedRoutePairs: routing.failedRoutePairs,
      incompleteData,
      warnings,
      providerMetadata: {
        venueProvider: "overpass",
        routingProvider: "osrm",
        geocodingProvider: "nominatim",
        overpassAttribution: OVERPASS_ATTRIBUTION,
        osrmTransportMode: transportMode,
        venueCacheHit: discovery.cached,
        routingBatchCount: routing.batchCount,
        routingFailedBatchCount: routing.failedBatchCount,
        searchRadiusMeters,
        searchAnchors: discovery.anchors,
      },
      dataProvenance: {
        venueSources,
        travelTimeSources,
        discoveredVenueCount: discovery.venues.length,
        confirmedUnreachableCount,
        failedRouteCount,
      },
    };
  }

  /**
   * Runs the full geospatial pipeline and passes discovered venues + travel-time results
   * directly into the existing deterministic `solveFairness` optimizer.
   */
  async function discoverAndSolve(
    request: GeospatialSolveRequest
  ): Promise<GeospatialSolveResponse> {
    const discovery = await discover(request);
    const solution = solveFairness({
      participants: request.participants,
      venues: discovery.venues,
      travelTimes: discovery.travelTimes,
      vetoedIds: request.vetoedIds,
      strategy: request.strategy,
    });

    if (discovery.incompleteData && !solution.warnings.some((w) => w.includes("incomplete"))) {
      solution.warnings.push(
        "Geospatial data was incomplete; venues missing failed routing results were not fabricated."
      );
    }

    return { discovery, solution };
  }

  return {
    geocode: geocoder.geocode,
    discover,
    discoverAndSolve,
  };
}

export const geospatialPipeline = createGeospatialPipeline();
