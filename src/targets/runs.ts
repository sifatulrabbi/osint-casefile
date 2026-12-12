import type { Candidate } from "../search/detect";
import type { RunItem } from "../search/plan";

export const targetKey = (target: Candidate) => `${target.kind}:${target.value}`;
export const targetPath = (target: Candidate) => `/target/${target.kind}/${encodeURIComponent(target.value)}`;

const itemKey = (item: RunItem) => `${item.lookup.key}\u0000${JSON.stringify(item.params)}`;

export function createTargetRuns() {
  let runs: Record<string, RunItem[]> = {};
  const listeners = new Set<() => void>();
  const commit = (next: Record<string, RunItem[]>) => {
    runs = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot: () => runs,
    add(target: Candidate, items: RunItem[]) {
      const key = targetKey(target);
      const existing = runs[key] ?? [];
      const seen = new Set(existing.map(itemKey));
      const fresh = items.filter((item) => !seen.has(itemKey(item)) && seen.add(itemKey(item)));
      if (fresh.length) commit({ ...runs, [key]: [...existing, ...fresh] });
    },
    remove(target: Candidate) {
      const { [targetKey(target)]: _removed, ...rest } = runs;
      commit(rest);
    },
  };
}

export type TargetRuns = ReturnType<typeof createTargetRuns>;
