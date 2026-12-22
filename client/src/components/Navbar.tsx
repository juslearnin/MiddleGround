import { DEMO_CITY } from "@middleground/shared";
import { Compass, MapPin } from "lucide-react";
import Link from "next/link";

export function Navbar() {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/70 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5 text-zinc-100 transition hover:opacity-90">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Compass className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">MiddleGround</span>
        </Link>

        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-xs font-medium text-zinc-300">
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            {DEMO_CITY.name}
          </span>
          <Link
            href="/workspace"
            className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            Workspace Preview
          </Link>
        </div>
      </div>
    </header>
  );
}
