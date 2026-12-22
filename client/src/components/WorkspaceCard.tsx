import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface WorkspaceCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
  children: ReactNode;
  className?: string;
}

export function WorkspaceCard({
  title,
  description,
  icon: Icon,
  badge,
  children,
  className = "",
}: WorkspaceCardProps) {
  return (
    <section
      className={`rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-5 shadow-sm backdrop-blur-sm ${className}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-800/80 text-zinc-300">
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
            <p className="mt-0.5 text-xs text-zinc-400">{description}</p>
          </div>
        </div>
        {badge ? (
          <span className="shrink-0 rounded-full border border-zinc-700/70 bg-zinc-800/70 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
            {badge}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}
