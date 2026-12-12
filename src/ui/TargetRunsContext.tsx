import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { Candidate } from "../search/detect";
import type { RunItem } from "../search/plan";
import { targetKey, type TargetRuns } from "../targets/runs";

const TargetRunsContext = createContext<TargetRuns | null>(null);
const NONE: RunItem[] = [];

export function TargetRunsProvider({ runs, children }: { runs: TargetRuns; children: ReactNode }) {
  return <TargetRunsContext.Provider value={runs}>{children}</TargetRunsContext.Provider>;
}

export function useTargetRunsStore(): TargetRuns {
  const runs = useContext(TargetRunsContext);
  if (!runs) throw new Error("useTargetRunsStore needs a TargetRunsProvider");
  return runs;
}

export function useTargetRuns(target: Candidate): RunItem[] {
  const runs = useTargetRunsStore();
  return useSyncExternalStore(runs.subscribe, runs.getSnapshot)[targetKey(target)] ?? NONE;
}
