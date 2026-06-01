import { AlertTriangle } from "lucide-react";
import type { AssigneeFilterLoadState } from "../hooks/usePersistedAssigneeFilter.ts";
import type { AssigneeFilterStorageVersion } from "../boardAssigneeFilterStorage.ts";

type AssigneeFilterStorageBannerProps = {
  loadState: AssigneeFilterLoadState;
  storageVersion: AssigneeFilterStorageVersion;
};

export const AssigneeFilterStorageBanner = ({
  loadState,
  storageVersion,
}: AssigneeFilterStorageBannerProps) => {
  if (loadState.status !== "error") {
    return null;
  }

  const headline =
    loadState.issue === "forward-deploy"
      ? "Forward deploy broke saved filters"
      : "Rollback broke saved filters";

  const explanation =
    loadState.issue === "forward-deploy"
      ? "v2 was deployed, but this browser still has v1 data (a plain string). JSON.parse fails on load."
      : "v1 was rolled back, but this browser still has v2 data (JSON). The old code only understands CSV.";

  return (
    <div
      role="alert"
      className="border-b border-red-200 bg-red-50"
    >
      <div className="mx-auto max-w-6xl px-4 py-3 flex gap-3">
        <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold text-red-900">{headline}</p>
          <p className="text-red-800 mt-1">{explanation}</p>
          <p className="text-red-700 mt-1 font-mono text-xs">{loadState.error}</p>
          <p className="text-red-600/90 mt-2 text-xs">
            Running storage version {storageVersion}. Clear site data or fix the
            read path — persisted state does not roll back with the bundle.
          </p>
        </div>
      </div>
    </div>
  );
};
