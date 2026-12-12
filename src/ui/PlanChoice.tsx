import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { lookupEntry } from "../history/store";
import type { Candidate } from "../search/detect";
import { planLookups, readyParams, type PlannedLookup, type RunItem } from "../search/plan";
import { useApiClient } from "./ApiClientContext";
import { useHistory } from "./HistoryContext";
import { useJobStore } from "./JobsContext";
import { lookupQuery } from "./LookupResult";
import { useTargetRunsStore } from "./TargetRunsContext";
import { useAvailableEndpoints } from "./useAvailableEndpoints";

export const plural = (n: number) => `${n} lookup${n === 1 ? "" : "s"}`;

export type PlanChoice = ReturnType<typeof usePlanChoice>;

export function usePlanChoice(candidate: Candidate | undefined, isDone: (lookup: PlannedLookup) => boolean = () => false) {
  const endpoints = useAvailableEndpoints();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [purpose, setPurpose] = useState("");
  const plan = useMemo(() => (candidate && endpoints.data ? planLookups(candidate, endpoints.data) : []), [candidate, endpoints.data]);
  const isOn = (lookup: PlannedLookup) => toggled[lookup.key] ?? (lookup.defaultOn && !isDone(lookup));
  const chosen = plan.filter(isOn);
  const quick = plan.filter((l) => l.defaultOn && !isDone(l));
  const deep = plan.filter((l) => !isDone(l));

  function build(lookups: PlannedLookup[] = chosen): { ok: true; items: RunItem[] } | { ok: false; problem: string } {
    if (!lookups.length) return { ok: false, problem: "Pick at least one lookup." };
    const items: RunItem[] = [];
    for (const lookup of lookups) {
      const params = readyParams(lookup, purpose);
      if (!params) return { ok: false, problem: `Fill in Purpose to run the ${lookup.title} lookup, or untick it.` };
      items.push({ lookup, params });
    }
    return { ok: true, items };
  }

  return {
    endpoints,
    plan,
    chosen,
    quick,
    deep,
    isOn,
    isDone,
    toggle: (lookup: PlannedLookup, on: boolean) => setToggled((t) => ({ ...t, [lookup.key]: on })),
    purpose,
    setPurpose,
    askPurpose: chosen.some((l) => l.needsPurpose),
    planNeedsPurpose: plan.some((l) => l.needsPurpose),
    build,
  };
}

export function useStartRun() {
  const jobStore = useJobStore();
  const runs = useTargetRunsStore();
  const client = useApiClient();
  const queryClient = useQueryClient();
  const history = useHistory();
  return (target: Candidate, items: RunItem[]) => {
    const lookups = items.filter((item) => !item.lookup.job);
    for (const item of items) {
      if (item.lookup.job) jobStore.start(item.lookup.job, target.value, item.params, target);
    }
    runs.add(target, lookups);
    for (const item of lookups) {
      void queryClient
        .fetchQuery(lookupQuery(client, queryClient, item))
        .then((result) => (result.ok ? history.record(lookupEntry(target, item, result.data, Date.now())) : undefined))
        .catch(() => undefined);
    }
  };
}

export function PlanChecklist({ choice, legend }: { choice: PlanChoice; legend: string }) {
  if (!choice.plan.length) return null;
  return (
    <fieldset>
      <legend className="text-sm text-ink-soft">{legend}</legend>
      <ul className="mt-2 grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {choice.plan.map((lookup) => (
          <li key={lookup.key}>
            <label className="flex cursor-pointer items-baseline gap-2">
              <input type="checkbox" checked={choice.isOn(lookup)} onChange={(e) => choice.toggle(lookup, e.target.checked)} />
              <span>{lookup.title}</span>
              {choice.isDone(lookup) ? (
                <span className="text-sm text-clear">already run</span>
              ) : (
                lookup.job && <span className="text-sm text-ink-soft">runs in the background</span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

export function PurposeField({ choice, whenPlanNeedsIt = false }: { choice: PlanChoice; whenPlanNeedsIt?: boolean }) {
  if (!choice.askPurpose && !(whenPlanNeedsIt && choice.planNeedsPurpose)) return null;
  return (
    <div className="max-w-xl">
      <label htmlFor="purpose" className="block text-sm font-semibold">
        Purpose
      </label>
      <input
        id="purpose"
        value={choice.purpose}
        onChange={(e) => choice.setPurpose(e.target.value)}
        aria-describedby="purpose-hint"
        className="mt-1 w-full rounded-sm border border-rule bg-sheet px-3 py-2"
      />
      <p id="purpose-hint" className="mt-1 text-sm text-ink-soft">
        The email lookup requires a reason, for example fraud prevention.
      </p>
    </div>
  );
}
