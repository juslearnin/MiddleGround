"use client";

import type { Participant, RankedVenue } from "@middleground/shared";
import { Crosshair } from "lucide-react";
import { useEffect, useRef } from "react";
import type L from "leaflet";

interface InteractiveMapProps {
  participants: Participant[];
  rankedVenues: RankedVenue[];
  selectedVenueId: string | null;
  onSelectVenue: (venueId: string) => void;
  onOpenVenueDetails: (venueId: string) => void;
  isDemoMode: boolean;
}

export default function InteractiveMap({
  participants,
  rankedVenues,
  selectedVenueId,
  onSelectVenue,
  onOpenVenueDetails,
  isDemoMode,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletRef = useRef<typeof L | null>(null);

  // Initialize Leaflet once on mount.
  useEffect(() => {
    let active = true;
    const node = containerRef.current;
    if (!node) return;

    void import("leaflet").then((leafletModule) => {
      if (!active || mapRef.current) return;
      const leaflet = leafletModule.default ?? leafletModule;
      leafletRef.current = leaflet;

      const map = leaflet.map(node, {
        center: [12.9716, 77.5946],
        zoom: 12,
        zoomControl: false,
      });

      leaflet.control.zoom({ position: "bottomright" }).addTo(map);

      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        })
        .addTo(map);

      layerGroupRef.current = leaflet.layerGroup().addTo(map);
      mapRef.current = map;
    });

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  // Re-render markers and connector lines when room state or selection changes.
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    const leaflet = leafletRef.current;
    if (!map || !group || !leaflet) return;

    group.clearLayers();
    const bounds: Array<[number, number]> = [];

    const selectedVenue = rankedVenues.find((r) => r.venue.id === selectedVenueId) ?? rankedVenues[0];

    // Draw straight-line participant-to-selected-venue connectors (clearly labeled in legend).
    if (selectedVenue) {
      for (const participant of participants) {
        const travel = selectedVenue.travelTimeBreakdown.find(
          (b) => b.participantId === participant.id
        );
        const line = leaflet.polyline(
          [
            [participant.lat, participant.lng],
            [selectedVenue.venue.lat, selectedVenue.venue.lng],
          ],
          {
            color: participant.color,
            weight: 2.5,
            opacity: 0.72,
            dashArray: "6 6",
          }
        );

        const label =
          travel?.durationMinutes !== null && travel?.durationMinutes !== undefined
            ? `${participant.name}: ${Math.round(travel.durationMinutes)} min`
            : `${participant.name}: travel time pending`;
        line.bindTooltip(label, { sticky: true });
        line.addTo(group);
      }
    }

    // Participant origin markers
    for (const participant of participants) {
      bounds.push([participant.lat, participant.lng]);
      const cleanName = participant.name.replace(/\s*\([^)]*\)/g, "").trim();
      const nameParts = cleanName.split(/\s+/).filter(Boolean);
      const initials =
        nameParts.length >= 2
          ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
          : (nameParts[0] || participant.name).slice(0, 2).toUpperCase();

      const icon = leaflet.divIcon({
        className: "mg-participant-marker",
        html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#0b1120;border:2.5px solid ${participant.color};color:${participant.color};font-size:11px;font-weight:700;box-shadow:0 0 14px ${participant.color}66;">${initials}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const travel = selectedVenue?.travelTimeBreakdown.find(
        (b) => b.participantId === participant.id
      );
      const timeText =
        travel?.durationMinutes !== null && travel?.durationMinutes !== undefined
          ? `${Math.round(travel.durationMinutes)} min to selected venue`
          : "No route calculated yet";

      const marker = leaflet.marker([participant.lat, participant.lng], { icon });
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.4;"><strong>${participant.name}</strong><br/><span style="color:#94a3b8;">${participant.lat.toFixed(4)}, ${participant.lng.toFixed(4)}</span><br/><span style="color:${participant.color};font-weight:600;">${timeText}</span></div>`
      );
      marker.addTo(group);
    }

    // Candidate venue markers
    rankedVenues.forEach((ranked, index) => {
      const { venue } = ranked;
      bounds.push([venue.lat, venue.lng]);
      const isSelected = selectedVenue?.venue.id === venue.id;

      const icon = leaflet.divIcon({
        className: "mg-venue-marker",
        html: isSelected
          ? `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;"><span class="mg-marker-halo"></span><span class="mg-marker-pulse"></span><div style="width:32px;height:32px;border-radius:9999px;background:linear-gradient(135deg,#c084fc 0%,#8b5cf6 50%,#ec4899 100%);border:2px solid #fdf4ff;color:#ffffff;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 24px rgba(192,132,252,0.9);">★</div></div>`
          : `<div style="width:24px;height:24px;border-radius:9999px;background:rgba(139,92,246,0.32);border:1.5px solid #a78bfa;color:#f5f3ff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);box-shadow:0 0 12px rgba(139,92,246,0.35);">#${index + 1}</div>`,
        iconSize: isSelected ? [40, 40] : [24, 24],
        iconAnchor: isSelected ? [20, 20] : [12, 12],
      });

      const marker = leaflet.marker([venue.lat, venue.lng], { icon });
      marker.on("click", () => {
        onSelectVenue(venue.id);
      });
      marker.on("dblclick", () => {
        onOpenVenueDetails(venue.id);
      });

      const scoreText =
        ranked.fairnessScore !== null ? `Fairness: ${ranked.fairnessScore}/100` : "Score pending";
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;"><strong>${venue.name}</strong><br/><span style="color:#94a3b8;text-transform:capitalize;">${venue.category} · ${venue.dataSource}</span><br/><span style="color:#34d399;font-weight:600;">${scoreText}</span> · avg ${ranked.averageTravelMinutes ?? "—"}m</div>`
      );
      marker.addTo(group);
    });

    if (bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [participants, rankedVenues, selectedVenueId, onSelectVenue, onOpenVenueDetails]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: Array<[number, number]> = [
      ...participants.map((p) => [p.lat, p.lng] as [number, number]),
      ...rankedVenues.map((r) => [r.venue.lat, r.venue.lng] as [number, number]),
    ];
    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [44, 44], maxZoom: 13 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 13);
    }
  };

  return (
    <div className="mg-dark-map relative isolate z-0 h-full min-h-[340px] w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-[#070b15]">
      <div ref={containerRef} className="h-full min-h-[340px] w-full" />

      {/* Top overlay legend */}
      <div className="pointer-events-none absolute left-3 right-24 top-3 z-[400] flex flex-wrap items-center gap-2">
        <span className="rounded-lg border border-slate-700/70 bg-[#070b15]/90 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
          {isDemoMode ? "Bengaluru · Synthetic Demo Map" : "Bengaluru · Live OSM Map"}
        </span>
        <span className="hidden rounded-lg border border-slate-700/60 bg-[#070b15]/85 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur-md sm:inline-block">
          Dashed lines = straight-line connectors
        </span>
      </div>

      {/* Recenter button */}
      <button
        type="button"
        onClick={handleRecenter}
        title="Fit all participants and venues"
        className="absolute right-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070b15]/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-cyan-200"
      >
        <Crosshair className="h-3.5 w-3.5" />
        Fit view
      </button>
    </div>
  );
}
