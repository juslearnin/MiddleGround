import { MessageSquareText } from "lucide-react";
import { WorkspaceCard } from "@/components/WorkspaceCard";

export function MediatorPlaceholder() {
  return (
    <WorkspaceCard
      title="Mediator Panel"
      description="Group compromise explanations and constraint parsing placeholder."
      icon={MessageSquareText}
      badge="Planned"
    >
      <div className="rounded-lg border border-dashed border-zinc-700/80 bg-zinc-950/50 p-5 text-center">
        <p className="text-xs font-medium text-zinc-300">AI mediator not integrated</p>
        <p className="mt-1 text-xs text-zinc-500">
          Structured preference parsing and plain-language trade-off summaries will be added when
          Gemini is integrated in a later batch.
        </p>
      </div>
    </WorkspaceCard>
  );
}
