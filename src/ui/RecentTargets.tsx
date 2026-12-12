import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { KIND_LABELS } from "../search/kinds";
import { targetPath } from "../targets/runs";
import { HISTORY_KEY, useHistory } from "./HistoryContext";

const SHOWN = 8;
const savedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export function RecentTargets() {
  const { store } = useHistory();
  const targets = useQuery({ queryKey: [...HISTORY_KEY, "targets"], queryFn: () => store.targets() });
  if (!targets.data?.length) return null;
  return (
    <section aria-labelledby="recent-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="recent-title" className="text-lg font-bold tracking-tight">
          Recent
        </h2>
        <Link to="/history" className="text-sm text-ink-soft underline underline-offset-2 hover:text-ink">
          All history
        </Link>
      </div>
      <ul className="divide-y divide-rule border-y border-rule">
        {targets.data.slice(0, SHOWN).map(({ target, results, lastSavedAt }) => (
          <li key={`${target.kind}:${target.value}`} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2">
            <span className="min-w-0">
              <Link to={targetPath(target)} className="font-mono break-all underline decoration-rule underline-offset-2 hover:decoration-ink">
                {target.value}
              </Link>{" "}
              <span className="text-sm text-ink-soft">{KIND_LABELS[target.kind]}</span>
            </span>
            <span className="text-sm text-ink-soft">
              {results === 1 ? "1 result" : `${results} results`}, {savedDate.format(lastSavedAt)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
