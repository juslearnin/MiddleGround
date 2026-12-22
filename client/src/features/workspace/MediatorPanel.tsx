"use client";

import type { RankedVenue } from "@middleground/shared";
import { motion } from "framer-motion";
import { Bot, Sparkles } from "lucide-react";

interface MediatorPanelProps {
  selectedVenue: RankedVenue | null;
  topVenue: RankedVenue | null;
  vetoedCount: number;
  warnings: string[];
  isProcessing: boolean;
  lastVetoMessage: string | null;
}

export function MediatorPanel({
  selectedVenue,
  topVenue,
  vetoedCount,
  warnings,
  isProcessing,
  lastVetoMessage,
}: MediatorPanelProps) {
  const focus = selectedVenue ?? topVenue;

  return (
    <div className="mg-glass flex flex-col rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-500/25 to-cyan-500/20 text-violet-200">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">AI Mediator</h3>
            <p className="text-[11px] text-slate-400">
              {isProcessing ? "Re-evaluating room state..." : "Grounded in solver output"}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            isProcessing
              ? "border border-cyan-400/30 bg-cyan-500/15 text-cyan-200"
              : "border border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isProcessing ? "animate-pulse bg-cyan-300" : "bg-emerald-400"
            }`}
          />
          {isProcessing ? "Active" : "Grounded"}
        </span>
      </div>

      <div className="mt-4 space-y-2.5">
        {lastVetoMessage ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-pink-400/25 bg-pink-500/10 p-3 text-xs leading-relaxed text-pink-100"
          >
            <p className="font-semibold text-pink-200">Veto &amp; Rerank Update</p>
            <p className="mt-1">{lastVetoMessage}</p>
          </motion.div>
        ) : null}

        {focus ? (
          <motion.div
            key={focus.venue.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-violet-400/25 bg-[#070b15]/85 p-3.5 text-xs leading-relaxed text-slate-300"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                <Bot className="h-3.5 w-3.5" />
                Trade-off Summary
              </span>
              <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                {[0, 0.15, 0.3, 0.45].map((delay) => (
                  <span
                    key={delay}
                    className={`w-0.5 rounded-full bg-gradient-to-t from-violet-400 to-cyan-300 ${
                      isProcessing ? "mg-voice-bar h-3.5" : "h-2 opacity-60"
                    }`}
                    style={isProcessing ? { animationDelay: `${delay}s` } : undefined}
                  />
                ))}
              </span>
            </div>
            <p>{focus.explanation}</p>
            {focus.preferencePenaltyBreakdown.softPreferenceNotes.length > 0 ? (
              <ul className="mt-2 space-y-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                {focus.preferencePenaltyBreakdown.softPreferenceNotes.slice(0, 3).map((note) => (
                  <li key={note}>• {note}</li>
                ))}
              </ul>
            ) : null}
          </motion.div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-700/80 bg-[#070b15]/60 p-4 text-xs text-slate-400">
            No venue rankings yet. Run discovery or load the Bengaluru demo to view solver-grounded
            explanations.
          </div>
        )}

        {vetoedCount > 0 ? (
          <p className="text-[11px] text-slate-400">
            {vetoedCount} venue{vetoedCount === 1 ? "" : "s"} currently excluded by group veto.
          </p>
        ) : null}

        {warnings.length > 0 ? (
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/8 p-2.5 text-[11px] text-amber-200">
            {warnings[0]}
          </div>
        ) : null}

        <p className="text-[11px] text-slate-500">
          Conversational Gemini mediation is planned for the next AI batch; summaries shown here are
          generated directly from deterministic backend metrics.
        </p>
      </div>
    </div>
  );
}
