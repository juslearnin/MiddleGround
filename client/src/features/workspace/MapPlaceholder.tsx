import { DEMO_CITY } from "@middleground/shared";
import { Map } from "lucide-react";
import { WorkspaceCard } from "@/components/WorkspaceCard";

export function MapPlaceholder() {
  return (
    <WorkspaceCard
      title="Map View"
      description="Interactive road-network and venue map placeholder (Leaflet not integrated yet)."
      icon={Map}
      badge={`${DEMO_CITY.name} Demo`}
      className="h-full"
    >
      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-700/80 bg-zinc-950/60 p-6 text-center">
        <Map className="mb-3 h-8 w-8 text-zinc-600" />
        <p className="text-sm font-medium text-zinc-300">Map canvas placeholder</p>
        <p className="mt-1 max-w-sm text-xs text-zinc-500">
          Centered around {DEMO_CITY.name}, {DEMO_CITY.country} ({DEMO_CITY.center.lat},{" "}
          {DEMO_CITY.center.lng}). Road-network routes and pins will render here in a future batch.
        </p>
      </div>
    </WorkspaceCard>
  );
}
