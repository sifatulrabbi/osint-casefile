import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import type { Candidate } from "../search/detect";
import { KIND_LABELS } from "../search/kinds";
import { targetPath } from "../targets/runs";
import { HISTORY_KEY, useHistory } from "./HistoryContext";
import { useTargetRunsStore } from "./TargetRunsContext";

const savedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export function HistoryPage() {
  const { store } = useHistory();
  const runs = useTargetRunsStore();
  const queryClient = useQueryClient();
  const targets = useQuery({ queryKey: [...HISTORY_KEY, "targets"], queryFn: () => store.targets() });
  const [confirmingClear, setConfirmingClear] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: HISTORY_KEY });

  async function remove(target: Candidate) {
    await store.removeTarget(target);
    runs.remove(target);
    await refresh();
  }

  async function clearAll() {
    await store.clear();
    for (const { target } of targets.data ?? []) runs.remove(target);
    setConfirmingClear(false);
    await refresh();
  }

  return (
    <section aria-labelledby="history-title" className="space-y-6">
      <div>
        <h2 id="history-title" className="text-2xl font-bold tracking-tight">
          History
        </h2>
        <p className="mt-1 max-w-prose text-ink-soft">
          Every lookup that came back is saved in this browser, so reopening a target spends nothing. Failed lookups are not saved.
        </p>
      </div>

      {targets.isError && (
        <p role="alert" className="text-leak">
          Could not read the saved history: {targets.error.message}
        </p>
      )}

      {targets.data?.length === 0 && (
        <p className="text-ink-soft">
          Nothing saved yet. Results are saved as soon as a lookup comes back, starting from the <Link to="/" className="underline underline-offset-2">search page</Link>.
        </p>
      )}

      {targets.data && targets.data.length > 0 && (
        <>
          <ul className="divide-y divide-rule border-y border-rule">
            {targets.data.map(({ target, results, lastSavedAt }) => (
              <li key={`${target.kind}:${target.value}`} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-3">
                <Link to={targetPath(target)} className="min-w-0 basis-72 grow truncate font-mono font-semibold underline decoration-rule underline-offset-2 hover:decoration-ink">
                  {target.value}
                </Link>
                <span className="w-32 text-sm text-ink-soft">{KIND_LABELS[target.kind]}</span>
                <span className="w-24 text-sm text-ink-soft">{results === 1 ? "1 result" : `${results} results`}</span>
                <span className="w-44 text-sm text-ink-soft">{savedDate.format(lastSavedAt)}</span>
                <button type="button" onClick={() => void remove(target)} aria-label={`Delete ${target.value} from history`} className="text-sm text-ink-soft underline underline-offset-2 hover:text-leak">
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-baseline gap-4 text-sm">
            {confirmingClear ? (
              <>
                <span>Delete every saved result? This cannot be undone.</span>
                <button type="button" onClick={() => void clearAll()} className="rounded-sm bg-leak px-3 py-1 font-semibold text-sheet">
                  Delete all history
                </button>
                <button type="button" onClick={() => setConfirmingClear(false)} className="underline underline-offset-2">
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmingClear(true)} className="text-ink-soft underline underline-offset-2 hover:text-leak">
                Delete all history…
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
