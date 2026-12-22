"use client";

import { RoomIdSchema } from "@middleground/shared";
import { ArrowRight, Info, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export function LandingActions() {
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const handleCreatePlaceholder = () => {
    setError("");
    setNotice(
      "Room creation is not enabled yet. Real-time rooms will be wired up in an upcoming batch. You can inspect the workspace shell below."
    );
  };

  const handleJoinPlaceholder = (event: FormEvent) => {
    event.preventDefault();
    const parsed = RoomIdSchema.safeParse(roomCode);
    if (!parsed.success) {
      setNotice("");
      setError(parsed.error.issues[0]?.message || "Enter a valid room code.");
      return;
    }

    setError("");
    setNotice(
      `Room "${parsed.data.toUpperCase()}" was validated locally, but live room joining is not connected yet.`
    );
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 shadow-xl shadow-black/30 backdrop-blur-sm">
      <div className="space-y-5">
        <button
          type="button"
          onClick={handleCreatePlaceholder}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          Create Room
        </button>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-800" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
            <span className="bg-zinc-900 px-3 text-zinc-500">or join with a room code</span>
          </div>
        </div>

        <form onSubmit={handleJoinPlaceholder} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="e.g. BLR-2026"
              aria-label="Room code"
              className="flex-1 rounded-lg border border-zinc-700/80 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800"
            >
              Join Room
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {error ? <p className="text-xs text-rose-400">{error}</p> : null}
        </form>

        {notice ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/20 bg-sky-500/10 p-3 text-xs text-sky-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <div className="space-y-1.5">
              <p>{notice}</p>
              <Link
                href="/workspace"
                className="inline-flex items-center gap-1 font-medium text-sky-300 underline decoration-sky-500/50 underline-offset-2 hover:text-sky-200"
              >
                Open workspace placeholder
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
