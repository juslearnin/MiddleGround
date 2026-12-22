"use client";

import type { Participant, RankedVenue } from "@middleground/shared";
import { motion } from "framer-motion";
import { Ban, CheckCircle2, ChevronRight, MapPin } from "lucide-react";

interface VenueCardProps {
  ranked: RankedVenue;
  rankIndex: number;
  participants: Participant[];
  isSelected: boolean;
  onSelect: () => void;
  onOpenDetails: () => void;
  onVeto: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  overpass: "Overpass",
  cache: "Cached",
  demo: "Synthetic Demo",
};

export function VenueCard({
  ranked,
  rankIndex,
  participants,
  isSelected,
  onSelect,
  onOpenDetails,
  onVeto,
}: VenueCardProps) {
  const { venue } = ranked;
  const participantMap = new Map(participants.map((p) => [p.id, p]));

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onSelect}
      className={`group cursor-pointer rounded-2xl border p-4 transition duration-200 ${
        isSelected
          ? "border-emerald-400/45 bg-emerald-500/10 shadow-[0_0_24px_-10px_rgba(16,185,129,0.55)]"
          : "border-slate-800/80 bg-[#0b1120]/75 hover:border-violet-400/35 hover:bg-[#101830]/85"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${
                rankIndex === 0
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              #{rankIndex + 1}
            </span>
            <h4 className="truncate text-sm font-semibold text-slate-50">{venue.name}</h4>
            {rankIndex === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Fairest
              </span>
            ) : null}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="capitalize">{venue.category}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              {venue.address ?? `${venue.lat.toFixed(4)}, ${venue.lng.toFixed(4)}`}
            </span>
            <span className="rounded border border-slate-700/80 px-1.5 py-0.2 text-[10px] text-slate-400">
              {SOURCE_LABELS[venue.dataSource] ?? venue.dataSource}
            </span>
          </div>
        </div>

        {ranked.fairnessScore !== null ? (
          <div className="shrink-0 text-right">
            <p className="text-lg font-extrabold leading-none text-emerald-300">
              {ranked.fairnessScore.toFixed(0)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">fairness</p>
          </div>
        ) : null}
      </div>

      {/* Per-participant travel times */}
      <div className="mt-3 flex flex-wrap gap-2">
        {ranked.travelTimeBreakdown.map((item) => {
          const color = participantMap.get(item.participantId)?.color ?? "#38bdf8";
          return (
            <span
              key={item.participantId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#070b15]/80 px-2.5 py-1 text-[11px] text-slate-200"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
              <span className="max-w-[90px] truncate text-slate-400">
                {item.participantName.split(" ")[0]}
              </span>
              <span className="font-semibold text-slate-100">
                {item.durationMinutes !== null ? `${Math.round(item.durationMinutes)}m` : "—"}
              </span>
            </span>
          );
        })}
      </div>

      {/* Metrics & actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-3">
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span>
            Avg <strong className="text-slate-200">{ranked.averageTravelMinutes !== null ? `${Math.round(ranked.averageTravelMinutes)}m` : "—"}</strong>
          </span>
          <span>
            Max <strong className="text-slate-200">{ranked.maximumTravelMinutes !== null ? `${Math.round(ranked.maximumTravelMinutes)}m` : "—"}</strong>
          </span>
          <span>
            Gap <strong className="text-cyan-300">{ranked.travelTimeGap !== null ? `${Math.round(ranked.travelTimeGap)}m` : "—"}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onVeto}
            className="inline-flex items-center gap-1 rounded-lg border border-pink-400/25 bg-pink-500/10 px-2.5 py-1 text-[11px] font-medium text-pink-200 transition hover:bg-pink-500/20"
          >
            <Ban className="h-3 w-3" />
            Veto
          </button>
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-200"
          >
            Details
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
