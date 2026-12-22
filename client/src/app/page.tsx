import { DEMO_CITY } from "@middleground/shared";
import { Equal, MapPin, Scale, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { LandingActions } from "@/features/landing/LandingActions";

const HIGHLIGHTS = [
  {
    icon: Scale,
    title: "Balanced travel burden",
    description: "Optimize for average commute, worst-case time, and fairness disparity together.",
  },
  {
    icon: Equal,
    title: "Group constraints",
    description: "Respect dietary needs, budgets, preferred vibes, and individual venue vetoes.",
  },
  {
    icon: Sparkles,
    title: "Explainable trade-offs",
    description: "Surface clear reasoning behind every recommended compromise.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/25 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
              <MapPin className="h-3.5 w-3.5" />
              Initial demo city: {DEMO_CITY.name}, {DEMO_CITY.country}
            </div>

            <h1 className="mt-6 text-4xl font-bold tracking-tight text-zinc-50 sm:text-5xl">
              Find the fairest place to meet.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400">
              MiddleGround helps groups of friends pick a meeting spot that balances real travel
              times, personal preferences, and group compromise — without one person always making
              the longest trip.
            </p>

            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4"
                >
                  <Icon className="mb-2.5 h-4 w-4 text-sky-400" />
                  <h2 className="text-xs font-semibold text-zinc-100">{title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5">
            <LandingActions />
          </section>
        </div>
      </main>
    </div>
  );
}
