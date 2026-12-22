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
    accent: "text-cyan-300 border-cyan-400/30 bg-cyan-500/12",
  },
  {
    icon: Scale,
    title: "Fair for Everyone",
    description: "Deterministic optimization balancing average, worst-case, and disparity.",
    accent: "text-emerald-300 border-emerald-400/30 bg-emerald-500/12",
  },
  {
    icon: Users,
    title: "Group Decisions",
    description: "Shared preferences, live presence, venue vetoes, and instant reranking.",
    accent: "text-violet-300 border-violet-400/30 bg-violet-500/12",
  },
  {
    icon: Sparkles,
    title: "AI Mediator",
    description: "Explains trade-offs grounded strictly in verified solver metrics.",
    accent: "text-pink-300 border-pink-400/30 bg-pink-500/12",
  },
];

export function HeroSection({ onCreateRoom, onJoinRoom }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden pb-16 pt-14 sm:pb-20 sm:pt-20 lg:pt-24">
      {/* Atmospheric Bengaluru-inspired skyline & electric violet-cyan ribbon */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-24 top-4 h-[440px] w-[440px] rounded-full bg-violet-600/24 blur-[130px]" />
        <div className="absolute -right-24 top-10 h-[420px] w-[420px] rounded-full bg-cyan-500/18 blur-[130px]" />
        <div className="absolute bottom-0 left-1/2 h-72 w-[980px] -translate-x-1/2 rounded-full bg-fuchsia-600/14 blur-[120px]" />

        {/* Flowing ribbon waves */}
        <svg
          className="mg-hero-wave absolute -bottom-10 left-0 h-64 w-[112%] opacity-75"
          viewBox="0 0 1440 300"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="wave-grad-main" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.42" />
              <stop offset="40%" stopColor="#c084fc" stopOpacity="0.3" />
              <stop offset="70%" stopColor="#3b82f6" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.36" />
            </linearGradient>
          </defs>
          <path
            d="M0 175 C 240 85, 480 245, 760 155 C 1020 75, 1220 205, 1440 120 L1440 300 L0 300 Z"
            fill="url(#wave-grad-main)"
          />
          <path
            d="M0 198 C 290 125, 560 260, 860 172 C 1100 105, 1290 218, 1440 156"
            stroke="rgba(192,132,252,0.55)"
            strokeWidth="2"
          />
          <path
            d="M0 215 C 320 145, 620 270, 920 190 C 1140 130, 1320 230, 1440 176"
            stroke="rgba(34,211,238,0.42)"
            strokeWidth="1.5"
          />
        </svg>

        {/* Subtle geometric Bengaluru skyline silhouette (Vidhana Soudha inspired dome) */}
        <svg
          className="absolute bottom-0 left-1/2 h-44 w-full max-w-6xl -translate-x-1/2 opacity-25"
          viewBox="0 0 1200 180"
          fill="none"
          preserveAspectRatio="xMidYMax meet"
        >
          <path
            d="M0 180V142H62V112H108V142H150V96H182V68H210V96H246V128H310V180M310 180V116H360V88H378V62H396V88H418V116H468V180M468 180V126H520V108H552V100C575 74 625 74 648 100V108H682V126H736V180M736 180V104H790V74H835V104H882V124H940V84H986V52H1020V84H1065V118H1125V145H1200V180"
            stroke="url(#wave-grad-main)"
            strokeWidth="1.6"
            fill="rgba(9,13,26,0.55)"
          />
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/12 px-4 py-1.5 text-xs font-medium text-violet-100 shadow-[0_0_24px_-10px_rgba(139,92,246,0.7)]"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-300" />
            Demo city: Bengaluru, India
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="mt-7 text-4xl font-extrabold tracking-tight text-slate-50 sm:text-6xl lg:text-[66px] lg:leading-[1.06]"
          >
            Find the <span className="mg-text-gradient">fairest</span> place to meet.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
          >
            An AI-powered group planner that finds meetup locations everyone can agree on — fairly.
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
              className="mg-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-8 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Create Room
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onJoinRoom}
              className="mg-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-8 py-3.5 text-sm font-semibold sm:w-auto"
            >
              Join Room
            </button>
            <Link
              href="/workspace?demo=true"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3.5 text-sm font-medium text-cyan-300 transition hover:text-cyan-200 sm:w-auto"
            >
              Explore Demo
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
              className="mg-glass group rounded-2xl p-5 transition duration-200 hover:-translate-y-1 hover:border-violet-400/40"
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
