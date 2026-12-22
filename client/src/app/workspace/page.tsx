import { Loader2 } from "lucide-react";
import { Suspense } from "react";
import { WorkspaceShell } from "@/features/workspace/WorkspaceShell";

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#05070e] text-sm text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-300" />
          Loading MiddleGround workspace...
        </div>
      }
    >
      <WorkspaceShell />
    </Suspense>
  );
}
