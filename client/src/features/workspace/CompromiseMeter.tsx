"use client";

import type { Participant, RankedVenue } from "@middleground/shared";
import { motion } from "framer-motion";
import { AlertCircle, Scale } from "lucide-react";

interface CompromiseMeterProps {
  venue: RankedVenue | null;
  participants: Participant[];
  strategy: string | null;
}

export function CompromiseMeter({ venue, participants, strategy }: CompromiseMeterProps) {
  if (!venue) {
    return (
      <div className="mg-glass rounded-2xl p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-300">
            <Scale className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Compromise Meter</h3>
            <p className="text-xs text-slate-400">Select or discover venues to inspect fairness.</p>
          </div>
        </div>
      </div>
    );
  }

  const score = venue.fairnessScore;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const halfCircumference = circumference / 2;
  const progress = score !== null ? Math.max(0, Math.min(100, score)) / 100 : 0;
  const dashOffset = halfCircumference * (1 - progress);

  const participantById = new Map(participants.map((p) => [p.id, p]));
  const maxDuration = Math.max(
    1,
    ...venue.travelTimeBreakdown.map((b) => b.durationMinutes ?? 0)
  );

  return (
    <div className="mg-glass rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
            <Scale className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Compromise Meter</h3>
            <p className="text-[11px] text-slate-400">
              {strategy ? `Solver: ${strategy.replace("_", " ")}` : "Deterministic backend metrics"}
            </p>
          </div>
        </div>
      </div>

      {/* Semi-circular animated fairness gauge (ONLY when solver supplies fairnessScore) */}
      <div className="mt-4 flex flex-col items-center">
        {score !== null ? (
          <div className="relative h-28 w-44">
            <svg viewBox="0 0 140 82" className="h-full w-full overflow-visible">
              <defs>
                <linearGradient id="mg-meter-grad" x1="0" y1="0" x2="140" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#8b5cf6" />
                  <stop offset="50%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
              <path
                d="M 14 70 A 56 56 0 0 1 126 70"
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <motion.path
                d="M 14 70 A 56 56 0 0 1 126 70"
                fill="none"
                stroke="url(#mg-meter-grad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={halfCircumference}
                initial={{ strokeDashoffset: halfCircumference }}
                animate={{ strokeDashoffset: dashOffset }}
                transition={{ duration: 0.65, ease: "easeOut" }}
              />
            </svg>
            <div className="absolute inset-x-0 bottom-1 text-center">
              <p className="text-3xl font-extrabold tracking-tight text-slate-50">
                {score.toFixed(1)}
              </p>
              <p className="text-[11px] font-medium text-emerald-300">Solver Fairness Score</p>
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Fairness score unavailable for ineligible or incomplete venue.
          </div>
        )}
      </div>

      {/* Transparent backend metrics */}
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-slate-800/80 bg-[#070b15]/70 px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Avg</p>
          <p className="mt-0.5 text-sm font-bold text-slate-100">
            {venue.averageTravelMinutes !== null ? `${Math.round(venue.averageTravelMinutes)}m` : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#070b15]/70 px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Worst</p>
          <p className="mt-0.5 text-sm font-bold text-slate-100">
            {venue.maximumTravelMinutes !== null ? `${Math.round(venue.maximumTravelMinutes)}m` : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#070b15]/70 px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Gap</p>
          <p className="mt-0.5 text-sm font-bold text-cyan-300">
            {venue.travelTimeGap !== null ? `${Math.round(venue.travelTimeGap)}m` : "—"}
          </p>
        </div>
      </div>

      {/* Per-participant breakdown bars */}
      <div className="mt-4 space-y-2.5">
        {venue.travelTimeBreakdown.map((item) => {
          const participant = participantById.get(item.participantId);
          const color = participant?.color ?? "#38bdf8";
          const widthPct =
            item.durationMinutes !== null ? Math.max(8, (item.durationMinutes / maxDuration) * 100) : 0;

          return (
            <div key={item.participantId} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-medium text-slate-300">{item.participantName}</span>
                <span className="shrink-0 font-semibold text-slate-100">
                  {item.durationMinutes !== null ? `${Math.round(item.durationMinutes)}m` : "—"}
                  {item.regretMinutes !== null && item.regretMinutes > 0 ? (
                    <span className="ml-1 text-[10px] font-normal text-slate-400">
                      (+{Math.round(item.regretMinutes)}m regret)
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-500/8 p-3">
        <p className="text-[11px] font-semibold text-violet-200">
          Why is this recommendation fair?
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">{venue.explanation}</p>
      </div>
    </div>
  );
}
