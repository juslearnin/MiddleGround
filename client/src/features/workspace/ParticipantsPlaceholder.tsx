import { DEMO_PARTICIPANTS } from "@middleground/shared";
import { Users } from "lucide-react";
import { WorkspaceCard } from "@/components/WorkspaceCard";

export function ParticipantsPlaceholder() {
  return (
    <WorkspaceCard
      title="Participants"
      description="Approximate Bengaluru demo locations — not real user addresses."
      icon={Users}
      badge={`${DEMO_PARTICIPANTS.length} demo`}
    >
      <ul className="space-y-2.5">
        {DEMO_PARTICIPANTS.map((participant) => (
          <li
            key={participant.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-3 py-2.5"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: participant.color }}
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-medium text-zinc-200">{participant.name}</p>
                <p className="text-[11px] text-zinc-500">
                  {participant.lat.toFixed(4)}, {participant.lng.toFixed(4)}
                </p>
              </div>
            </div>
            <span className="rounded border border-zinc-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-zinc-500">
              Pending
            </span>
          </li>
        ))}
      </ul>
    </WorkspaceCard>
  );
}
