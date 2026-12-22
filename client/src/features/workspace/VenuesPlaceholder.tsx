import { ListOrdered } from "lucide-react";
import { WorkspaceCard } from "@/components/WorkspaceCard";

export function VenuesPlaceholder() {
  return (
    <WorkspaceCard
      title="Venue Recommendations"
      description="Fairness-ranked meetup candidates will appear here."
      icon={ListOrdered}
      badge="Awaiting solver"
    >
      <div className="rounded-lg border border-dashed border-zinc-700/80 bg-zinc-950/50 p-5 text-center">
        <p className="text-xs font-medium text-zinc-300">No ranked venues yet</p>
        <p className="mt-1 text-xs text-zinc-500">
          Average travel time, worst-case commute, disparity gap, and venue veto controls will be
          connected in Batch 2 and beyond.
        </p>
      </div>
    </WorkspaceCard>
  );
}
