import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { MapPlaceholder } from "@/features/workspace/MapPlaceholder";
import { MediatorPlaceholder } from "@/features/workspace/MediatorPlaceholder";
import { ParticipantsPlaceholder } from "@/features/workspace/ParticipantsPlaceholder";
import { VenuesPlaceholder } from "@/features/workspace/VenuesPlaceholder";

export default function WorkspacePage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
              Shared Workspace
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Layout placeholder for the upcoming real-time collaborative meetup session.
            </p>
          </div>

          <span className="rounded-full border border-zinc-700/80 bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-300">
            Status: idle (foundation shell)
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <MapPlaceholder />
          </div>
          <div className="space-y-5 lg:col-span-5">
            <ParticipantsPlaceholder />
            <MediatorPlaceholder />
          </div>
          <div className="lg:col-span-12">
            <VenuesPlaceholder />
          </div>
        </div>
      </main>
    </div>
  );
}
