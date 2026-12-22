"use client";

import { motion } from "framer-motion";
import { ArrowRight, Cpu, Globe, Lock, Radar, Scale, ShieldCheck, Zap } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { ProductPreview } from "./ProductPreview";

interface LandingSectionsProps {
  onCreateRoom: () => void;
}

const STEPS = [
  {
    step: "1",
    title: "Create a room",
    description: "Start a private meetup session and get a unique invite code in seconds.",
  },
  {
    step: "2",
    title: "Invite friends",
    description: "Share the code or link so everyone joins with their own secure guest session.",
  },
  {
    step: "3",
    title: "Share locations & preferences",
    description: "Add Bengaluru areas, dietary needs, budget, vibes, and travel-time preferences.",
  },
  {
    step: "4",
    title: "Discover & decide together",
    description: "Inspect OSRM-backed rankings, veto options, and watch live reranking in real time.",
  },
];

const TECH = [
  {
    icon: Scale,
    name: "Deterministic Fairness Solver",
    detail: "Normalized multi-objective, minimax, and regret-aware strategies — zero LLM math.",
  },
  {
    icon: Radar,
    name: "Overpass & Nominatim",
    detail: "OpenStreetMap venue discovery and geocoding with strict provenance tracking.",
  },
  {
    icon: Globe,
    name: "OSRM Table Routing",
    detail: "Batched road-network travel times distinguishing unreachable routes from failures.",
  },
  {
    icon: Zap,
    name: "Socket.IO Collaboration",
    detail: "Versioned room state, live presence, and per-room serialized mutation locking.",
  },
  {
    icon: Lock,
    name: "Guest Session Security",
    detail: "256-bit random tokens stored as SHA-256 hashes with 12h expiry & socket eviction.",
  },
  {
    icon: Cpu,
    name: "Grounded AI Mediation",
    detail: "Explanations strictly reflect solver outputs; Gemini integration planned next.",
  },
];

export function LandingSections({ onCreateRoom }: LandingSectionsProps) {
  return (
    <>
      <ProductPreview />

      {/* How It Works */}
      <section id="how-it-works" className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 h-40 -translate-y-1/2 bg-gradient-to-r from-violet-600/15 via-cyan-500/15 to-fuchsia-600/15 blur-[90px]"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            How MiddleGround Works
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            From scattered locations to one fair plan.
          </h2>
        </div>

        <div className="relative mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((item, idx) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
              className="mg-glass relative rounded-2xl p-6 transition hover:-translate-y-1 hover:border-violet-400/35"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-xs font-extrabold text-white shadow-[0_0_20px_-6px_rgba(139,92,246,0.8)]">
                {item.step}
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-50">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.description}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Problem / Why Fairness Matters */}
      <section id="about" className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              The Problem
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
              The geographic midpoint isn&apos;t always fair.
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-400">
              In a sprawling city like Bengaluru, picking a cafe by average commute can leave a
              friend traveling from Yelahanka with a 49-minute trip while others arrive in 14.
              MiddleGround explicitly minimizes worst-case burden and travel-time disparity so
              everyone shares the compromise.
            </p>
          </div>

          <div className="mg-glass rounded-2xl p-6 lg:col-span-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Bengaluru Synthetic Comparison
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-200">Balanced Option</span>
                  <span className="text-xs font-semibold text-emerald-300">6m gap</span>
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  28m · 31m · 25m — avg 28m, worst-case 31m
                </p>
              </div>
              <div className="rounded-xl border border-pink-400/25 bg-pink-500/10 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-pink-200">Naive Midpoint</span>
                  <span className="text-xs font-semibold text-pink-300">35m gap</span>
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  14m · 18m · 49m — avg 27m, worst-case 49m
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Illustrative synthetic demo values from our unit test suite, not live routing data.
            </p>
          </div>
        </div>
      </section>

      {/* Technology */}
      <section id="technology" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="mg-glass-strong rounded-3xl p-8 sm:p-12">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
                Technology Stack
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
                Built for honesty, fairness, and speed.
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              No fabricated travel times or scores
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {TECH.map(({ icon: Icon, name, detail }) => (
              <div
                key={name}
                className="rounded-2xl border border-slate-800/80 bg-[#070b15]/70 p-5 transition hover:border-cyan-400/30"
              >
                <Icon className="h-5 w-5 text-cyan-300" />
                <h3 className="mt-3 text-sm font-semibold text-slate-100">{name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-5xl px-5 py-20 text-center sm:px-8">
        <div className="mg-glass-strong rounded-3xl px-6 py-14 sm:px-12">
          <h2 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            Stop arguing about where to meet.
          </h2>
          <p className="mg-text-gradient mt-2 text-2xl font-extrabold sm:text-3xl">
            Find your MiddleGround.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onCreateRoom}
              className="mg-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Create Room
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              href="/workspace?demo=true"
              className="mg-btn-secondary inline-flex w-full items-center justify-center rounded-xl px-7 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Launch Bengaluru Demo
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/70 bg-[#05070e]/90">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-slate-400 sm:flex-row sm:px-8">
          <BrandLogo size="sm" />
          <p>
            Powered by deterministic fairness optimization, OpenStreetMap, Nominatim, Overpass &amp;
            OSRM.
          </p>
          <p className="text-slate-500">Demo city: Bengaluru, India</p>
        </div>
      </footer>
    </>
  );
}
