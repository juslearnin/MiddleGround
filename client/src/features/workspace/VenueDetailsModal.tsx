"use client";

import type { Participant, RankedVenue } from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Ban, CheckCircle2, MapPin, Scale, X } from "lucide-react";
import { useState } from "react";

interface VenueDetailsModalProps {
  ranked: RankedVenue | null;
  rankPosition: number | null;
  participants: Participant[];
  onClose: () => void;
  onVeto: (venueId: string) => void;
}

type DetailTab = "overview" | "travel" | "preferences" | "why";

export function VenueDetailsModal({
  ranked,
  rankPosition,
  participants,
  onClose,
  onVeto,
}: VenueDetailsModalProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const participantMap = new Map(participants.map((p) => [p.id, p]));

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "travel", label: "Travel Times" },
    { id: "preferences", label: "Preference Match" },
    { id: "why", label: "Why This Works" },
  ];

  return (
    <AnimatePresence>
      {ranked ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22 }}
            className="mg-glass-strong max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition hover:text-cyan-300"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to recommendations
                </button>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-bold text-slate-50">{ranked.venue.name}</h2>
                  {rankPosition === 1 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Rank #1
                    </span>
                  ) : rankPosition ? (
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                      Rank #{rankPosition}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-cyan-300" />
                  {ranked.venue.address ??
                    `${ranked.venue.lat.toFixed(4)}, ${ranked.venue.lng.toFixed(4)}`}
                  <span className="ml-1 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] uppercase">
                    {ranked.venue.dataSource}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Available tags / metadata (never fabricated) */}
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-xs capitalize text-violet-200">
                {ranked.venue.category}
              </span>
              {ranked.venue.priceLevel !== null ? (
                <span className="rounded-full border border-slate-700 bg-slate-800/70 px-3 py-1 text-xs text-slate-200">
                  Price level {ranked.venue.priceLevel}/4
                </span>
              ) : (
                <span className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1 text-xs text-slate-500">
                  Price level unknown
                </span>
              )}
              {ranked.venue.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-slate-700/80 bg-[#070b15]/80 px-3 py-1 text-xs text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Tab bar matching MiddleGround visual reference */}
            <div className="mt-5 flex gap-1 overflow-x-auto border-b border-slate-800/90 pb-px">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative shrink-0 px-3.5 py-2 text-xs font-semibold transition ${
                      active ? "text-violet-200" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                    {active ? (
                      <motion.span
                        layoutId="venue-detail-tab-indicator"
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-violet-400 to-cyan-400"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 min-h-[160px]">
              {activeTab === "overview" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Score</p>
                      <p className="mt-1 text-lg font-extrabold text-emerald-300">
                        {ranked.fairnessScore !== null ? `${ranked.fairnessScore}` : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Avg</p>
                      <p className="mt-1 text-lg font-bold text-slate-100">
                        {ranked.averageTravelMinutes !== null
                          ? `${Math.round(ranked.averageTravelMinutes)}m`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Worst</p>
                      <p className="mt-1 text-lg font-bold text-slate-100">
                        {ranked.maximumTravelMinutes !== null
                          ? `${Math.round(ranked.maximumTravelMinutes)}m`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Gap</p>
                      <p className="mt-1 text-lg font-bold text-cyan-300">
                        {ranked.travelTimeGap !== null
                          ? `${Math.round(ranked.travelTimeGap)}m`
                          : "—"}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{ranked.explanation}</p>
                </div>
              ) : null}

              {activeTab === "travel" ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {ranked.travelTimeBreakdown.map((item) => {
                    const color = participantMap.get(item.participantId)?.color ?? "#38bdf8";
                    return (
                      <div
                        key={item.participantId}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070b15]/80 px-3.5 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <div>
                            <p className="text-xs font-semibold text-slate-100">
                              {item.participantName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Source: {item.source}
                              {item.distanceMeters !== null
                                ? ` · ${(item.distanceMeters / 1000).toFixed(1)} km`
                                : ""}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-slate-100">
                            {item.durationMinutes !== null
                              ? `${Math.round(item.durationMinutes)}m`
                              : "—"}
                          </p>
                          {item.regretMinutes !== null ? (
                            <p className="text-[10px] text-slate-400">
                              regret +{Math.round(item.regretMinutes)}m
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {activeTab === "preferences" ? (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] text-slate-400">Total penalty</p>
                      <p className="mt-0.5 font-bold text-slate-100">
                        {ranked.preferencePenalty.toFixed(3)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] text-slate-400">Unknown checks</p>
                      <p className="mt-0.5 font-bold text-amber-300">
                        {ranked.preferencePenaltyBreakdown.unknownMetadataCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#070b15]/75 p-3">
                      <p className="text-[10px] text-slate-400">Max travel penalty</p>
                      <p className="mt-0.5 font-bold text-slate-100">
                        {ranked.preferencePenaltyBreakdown.maxTravelPenalty.toFixed(3)}
                      </p>
                    </div>
                  </div>
                  {ranked.preferencePenaltyBreakdown.softPreferenceNotes.length > 0 ? (
                    <ul className="space-y-1.5 text-slate-300">
                      {ranked.preferencePenaltyBreakdown.softPreferenceNotes.map((note) => (
                        <li
                          key={note}
                          className="rounded-lg border border-slate-800/80 bg-[#070b15]/60 px-3 py-2"
                        >
                          {note}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-400">No soft preference penalties recorded.</p>
                  )}
                </div>
              ) : null}

              {activeTab === "why" ? (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/8 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <Scale className="h-4 w-4" />
                    Deterministic Fairness Breakdown
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-200">
                    {ranked.explanation}
                  </p>
                  {ranked.normalizedComponents ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
                      {Object.entries(ranked.normalizedComponents).map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-[#070b15]/75 p-2 text-center">
                          <p className="capitalize text-slate-400">{k}</p>
                          <p className="font-bold text-cyan-300">{v.toFixed(2)}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <p className="mt-3 text-[11px] text-slate-400">
                    Normalized cost: <strong className="text-slate-200">{ranked.optimizationCost.toFixed(4)}</strong>{" "}
                    (lower is better; fairness score is relative to the current eligible candidate pool).
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="mg-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onVeto(ranked.venue.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-pink-400/35 bg-pink-500/15 px-4 py-2 text-xs font-semibold text-pink-200 transition hover:bg-pink-500/25"
              >
                <Ban className="h-3.5 w-3.5" />
                Veto this venue
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
