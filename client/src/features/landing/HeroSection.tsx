"use client";

import { motion } from "framer-motion";
import { ArrowRight, Compass, MapPin, Scale, Sparkles, Users } from "lucide-react";
import Link from "next/link";

interface HeroSectionProps {
  onCreateRoom: () => void;
  onJoinRoom: () => void;
}

const FEATURES = [
  {
    icon: Compass,
    title: "Real Travel Times",
    description: "Road-network travel estimates via OSRM, not just straight-line distance.",
    accent: "text-cyan-300 border-cyan-400/25 bg-cyan-500/10",
  },
  {
    icon: Scale,
    title: "Fair for Everyone",
    description: "Deterministic optimization balancing average, worst-case, and disparity.",
    accent: "text-emerald-300 border-emerald-400/25 bg-emerald-500/10",
  },
  {
    icon: Users,
    title: "Group Decisions",
    description: "Shared preferences, live presence, venue vetoes, and instant reranking.",
    accent: "text-violet-300 border-violet-400/25 bg-violet-500/10",
  },
  {
    icon: Sparkles,
    title: "AI Mediator",
    description: "Explains trade-offs grounded strictly in verified solver metrics.",
    accent: "text-pink-300 border-pink-400/25 bg-pink-500/10",
  },
];

export function HeroSection({ onCreateRoom, onJoinRoom }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden pb-20 pt-14 sm:pb-28 sm:pt-20 lg:pt-24">
      {/* Atmospheric Bengaluru-inspired skyline & flowing wave */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute -right-24 top-16 h-96 w-96 rounded-full bg-cyan-500/16 blur-[120px]" />
        <div className="absolute bottom-0 left-1/2 h-64 w-[900px] -translate-x-1/2 rounded-full bg-indigo-600/15 blur-[110px]" />

        <svg
          className="mg-hero-wave absolute -bottom-8 left-0 h-56 w-[110%] opacity-60"
          viewBox="0 0 1440 280"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="wave-grad-1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.26" />
            </linearGradient>
          </defs>
          <path
            d="M0 165 C 240 90, 480 235, 760 155 C 1020 82, 1220 190, 1440 120 L1440 280 L0 280 Z"
            fill="url(#wave-grad-1)"
          />
          <path
            d="M0 195 C 290 130, 560 250, 860 175 C 1100 115, 1290 210, 1440 160"
            stroke="rgba(103,232,249,0.28)"
            strokeWidth="1.5"
          />
        </svg>

        {/* Subtle geometric Bengaluru skyline silhouette */}
        <svg
          className="absolute bottom-0 left-1/2 h-40 w-full max-w-6xl -translate-x-1/2 opacity-20"
          viewBox="0 0 1200 180"
          fill="none"
          preserveAspectRatio="xMidYMax meet"
        >
          <path
            d="M0 180V142H62V112H108V142H150V96H182V68H210V96H246V128H310V180M310 180V116H360V88H378V62H396V88H418V116H468V180M468 180V126H520V108H552V100C575 78 625 78 648 100V108H682V126H736V180M736 180V104H790V74H835V104H882V124H940V84H986V52H1020V84H1065V118H1125V145H1200V180"
            stroke="url(#wave-grad-1)"
            strokeWidth="1.5"
            fill="rgba(9,13,26,0.5)"
          />
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-4 py-1.5 text-xs font-medium text-violet-200"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-300" />
            Demo city: Bengaluru, India
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="mt-7 text-4xl font-extrabold tracking-tight text-slate-50 sm:text-6xl lg:text-[64px] lg:leading-[1.08]"
          >
            Find the <span className="mg-text-gradient">fairest place</span> to meet.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
          >
            An AI-powered group planner that finds meetup locations everyone can agree on — fairly.
            Balance road-network travel times, budgets, vibes, and vetoes in real time.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.24 }}
            className="mt-10 flex flex-col items-center justify-center gap-3.5 sm:flex-row"
          >
            <button
              type="button"
              onClick={onCreateRoom}
              className="mg-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Create Room
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onJoinRoom}
              className="mg-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Join Room
            </button>
            <Link
              href="/workspace?demo=true"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3.5 text-sm font-medium text-cyan-300 transition hover:text-cyan-200 sm:w-auto"
            >
              Try Bengaluru Demo
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </motion.div>
        </div>

        {/* 4 feature highlights */}
        <motion.div
          id="features"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.32 }}
          className="mt-16 grid gap-4 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4"
        >
          {FEATURES.map(({ icon: Icon, title, description, accent }) => (
            <div
              key={title}
              className="mg-glass group rounded-2xl p-5 transition duration-200 hover:-translate-y-1 hover:border-violet-400/35"
            >
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${accent}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-50">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{description}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
