"use client";

import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, MapPin, Scale, Sparkles, Star } from "lucide-react";
import Link from "next/link";

const PREVIEW_PARTICIPANTS = [
  { label: "A", name: "Aarav", area: "Indiranagar", color: "#a78bfa", time: "28m" },
  { label: "B", name: "Maya", area: "Jayanagar", color: "#38bdf8", time: "31m" },
  { label: "C", name: "Rohan", area: "Yelahanka", color: "#34d399", time: "25m" },
];

export function ProductPreview() {
  return (
    <section className="relative mx-auto max-w-7xl px-5 pb-20 pt-4 sm:px-8">
      <div className="mx-auto mb-6 max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-200">
          Interactive Product Preview · Synthetic Bengaluru Demo
        </span>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.55 }}
        className="mg-glass-strong relative overflow-hidden rounded-3xl p-4 sm:p-6"
      >
        {/* Subtle top gradient sheen */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
          aria-hidden="true"
        />

        {/* Mock window header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-100">Bengaluru Meetup</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Preview
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {PREVIEW_PARTICIPANTS.map((p) => (
                <span
                  key={p.label}
                  className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#0b1020] text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: p.color }}
                >
                  {p.label}
                </span>
              ))}
            </div>
            <Link
              href="/workspace?demo=true"
              className="mg-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
            >
              Open Live Workspace
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* 3-zone preview mirroring reference workspace */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Participants & prefs */}
          <div className="space-y-3 lg:col-span-3">
            <div className="rounded-2xl border border-slate-800/80 bg-[#070b15]/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-200">Participants (3)</p>
              <div className="mt-2.5 space-y-2">
                {PREVIEW_PARTICIPANTS.map((p) => (
                  <div
                    key={p.label}
                    className="flex items-center justify-between rounded-xl border border-slate-800/60 bg-[#0c1324]/70 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.label}
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold text-slate-100">{p.name}</p>
                        <p className="text-[10px] text-slate-400">{p.area}</p>
                      </div>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-[#070b15]/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-200">Group Preferences</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["Vegetarian", "Quiet", "≤₹900", "≤35m soft"].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-200"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Schematic dark Bengaluru map preview */}
          <div className="relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-2xl border border-violet-400/25 bg-[#060a14] p-4 lg:col-span-5">
            {/* Subtle grid roads */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
              viewBox="0 0 400 280"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 70 Q 120 90, 220 50 T 400 85 M0 160 Q 150 130, 260 185 T 400 150 M80 0 L110 280 M210 0 Q 190 140, 235 280 M320 0 L290 280"
                stroke="#38bdf8"
                strokeOpacity="0.32"
                strokeWidth="1"
              />
              {/* Dashed connectors from A/B/C to center star */}
              <path d="M195 45 L195 140" stroke="#34d399" strokeWidth="2" strokeDasharray="5 5" />
              <path d="M315 130 L195 140" stroke="#a78bfa" strokeWidth="2" strokeDasharray="5 5" />
              <path d="M125 235 L195 140" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 5" />
            </svg>

            {/* Glowing central halo */}
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(192,132,252,0.52) 0%, rgba(139,92,246,0.2) 45%, transparent 72%)",
              }}
            />

            {/* Floating participant pills */}
            <div className="relative z-10 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-[#070b15]/90 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Yelahanka · 25m
              </span>
            </div>

            <div className="relative z-10 flex items-center justify-between px-2">
              <span className="rounded-lg border border-violet-400/25 bg-[#0b1020]/85 px-2.5 py-1 text-[10px] text-violet-200 backdrop-blur-md">
                <Sparkles className="mr-1 inline h-3 w-3 text-cyan-300" />
                Balanced zone
              </span>

              <span className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-pink-200 bg-gradient-to-br from-violet-500 to-pink-500 text-white shadow-[0_0_24px_rgba(192,132,252,0.8)]">
                <span className="mg-marker-pulse" />
                <Star className="h-4 w-4 fill-current" />
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-[#070b15]/90 px-2.5 py-1 text-[10px] font-semibold text-violet-200">
                <span className="h-2 w-2 rounded-full bg-violet-400" />
                Indiranagar · 28m
              </span>
            </div>

            <div className="relative z-10 flex justify-start pl-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-[#070b15]/90 px-2.5 py-1 text-[10px] font-semibold text-cyan-200">
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                Jayanagar · 31m
              </span>
            </div>
          </div>

          {/* Compromise Meter + Top pick preview */}
          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800/80 bg-[#070b15]/85 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Scale className="h-4 w-4 text-emerald-300" />
                Compromise Meter
              </div>
              <div className="mt-2 flex items-center gap-4">
                <div className="relative h-16 w-28 shrink-0">
                  <svg viewBox="0 0 120 70" className="h-full w-full">
                    <defs>
                      <linearGradient id="preview-gauge" x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#8b5cf6" />
                        <stop offset="50%" stopColor="#22d3ee" />
                        <stop offset="100%" stopColor="#10b981" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 12 58 A 48 48 0 0 1 108 58"
                      fill="none"
                      stroke="rgba(148,163,184,0.18)"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 12 58 A 48 48 0 0 1 108 58"
                      fill="none"
                      stroke="url(#preview-gauge)"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray="151"
                      strokeDashoffset="32"
                    />
                  </svg>
                  <span className="absolute inset-x-0 bottom-0 text-center text-sm font-extrabold text-emerald-300">
                    Demo
                  </span>
                </div>
                <div className="grid flex-1 grid-cols-3 gap-1.5 text-center text-[10px]">
                  <div className="rounded-lg bg-[#0d1324] py-2">
                    <p className="text-slate-400">Avg</p>
                    <p className="font-bold text-slate-100">28m</p>
                  </div>
                  <div className="rounded-lg bg-[#0d1324] py-2">
                    <p className="text-slate-400">Max</p>
                    <p className="font-bold text-slate-100">31m</p>
                  </div>
                  <div className="rounded-lg bg-[#0d1324] py-2">
                    <p className="text-slate-400">Gap</p>
                    <p className="font-bold text-cyan-300">6m</p>
                  </div>
                </div>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Balanced travel burden across all 3 participants
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/8 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-50">
                    Hebbal Garden Roasters (Demo)
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                    <MapPin className="h-3 w-3 text-cyan-300" />
                    Synthetic fixture · Cafe
                  </p>
                </div>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  #1
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                Actual live fairness scores are computed by our deterministic backend solver once
                you enter the workspace.
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
