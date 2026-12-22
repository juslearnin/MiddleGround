"use client";

import type { Participant, RankedVenue } from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Ban, CheckCircle2, MapPin, Scale, X } from "lucide-react";

interface VenueDetailsModalProps {
  ranked: RankedVenue | null;
  rankPosition: number | null;
  participants: Participant[];
  onClose: () => void;
  onVeto: (venueId: string) => void;
}

export function VenueDetailsModal({
  ranked,
  rankPosition,
  participants,
  onClose,
  onVeto,
}: VenueDetailsModalProps) {
  const participantMap = new Map(participants.map((p) => [p.id, p]));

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
            <div className="mt-5 flex flex-wrap gap-2">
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

            {/* Travel times */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Individual Travel Times
              </h3>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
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
                          {item.durationMinutes !== null ? `${Math.round(item.durationMinutes)}m` : "—"}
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
            </div>

            {/* Ranking explanation */}
            <div className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-500/8 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <Scale className="h-4 w-4" />
                Why this venue ranked here
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{ranked.explanation}</p>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px]">
                <div className="rounded-lg bg-[#070b15]/70 py-2">
                  <p className="text-slate-400">Score</p>
                  <p className="font-bold text-emerald-300">
                    {ranked.fairnessScore !== null ? `${ranked.fairnessScore}/100` : "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-[#070b15]/70 py-2">
                  <p className="text-slate-400">Avg</p>
                  <p className="font-bold text-slate-100">
                    {ranked.averageTravelMinutes !== null ? `${Math.round(ranked.averageTravelMinutes)}m` : "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-[#070b15]/70 py-2">
                  <p className="text-slate-400">Max</p>
                  <p className="font-bold text-slate-100">
                    {ranked.maximumTravelMinutes !== null ? `${Math.round(ranked.maximumTravelMinutes)}m` : "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-[#070b15]/70 py-2">
                  <p className="text-slate-400">Gap</p>
                  <p className="font-bold text-cyan-300">
                    {ranked.travelTimeGap !== null ? `${Math.round(ranked.travelTimeGap)}m` : "—"}
                  </p>
                </div>
              </div>
            </div>

            {ranked.preferencePenaltyBreakdown.softPreferenceNotes.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Preference Compatibility Notes
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {ranked.preferencePenaltyBreakdown.softPreferenceNotes.map((note) => (
                    <li
                      key={note}
                      className="rounded-lg border border-slate-800/80 bg-[#070b15]/60 px-3 py-2"
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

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
