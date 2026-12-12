import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import type { Candidate } from "../search/detect";
import { KIND_LABELS } from "../search/kinds";
import type { RunItem } from "../search/plan";
import { exportFileName, targetCsv, targetJson } from "../export/export";
import { JOB_TITLES } from "../jobs/definitions";
import type { Job } from "../jobs/store";
import { sourceId, type HistoryEntry } from "../history/store";
import { collectLeads, type LeadSource } from "../targets/leads";
import { collectPeople } from "../targets/people";
import { resolveTarget } from "../targets/resolve";
import { summarize } from "../targets/summary";
import { targetKey, targetPath } from "../targets/runs";
import { useApiClient } from "./ApiClientContext";
import { CardFor } from "../cards/cards";
import { download } from "./download";
import { ExportButtons } from "./ExportButtons";
import { HISTORY_KEY, useHistory } from "./HistoryContext";
import { JobCard } from "./JobCard";
import { useJobs } from "./JobsContext";
import { LeadsPanel } from "./LeadsPanel";
import { IdentityPanel } from "./IdentityPanel";
import { PeoplePanel } from "./PeoplePanel";
import { LookupResult, lookupKey, lookupQuery } from "./LookupResult";
import { PlanChecklist, plural, PurposeField, usePlanChoice, useStartRun } from "./PlanChoice";
import { useTargetRuns, useTargetRunsStore } from "./TargetRunsContext";

const labelOf = (kind: string) => KIND_LABELS[kind as keyof typeof KIND_LABELS] ?? kind;

function TargetLinks({ targets }: { targets: Candidate[] }) {
  return targets.map((t, i) => (
    <span key={t.kind}>
      {i > 0 && ", "}
      <Link to={targetPath(t)} className="underline underline-offset-2 hover:text-ink">
        {labelOf(t.kind)}
      </Link>
    </span>
  ));
}

export function TargetPage() {
  const { kind = "", value = "" } = useParams();
  const resolved = resolveTarget(kind, value);
  if (!resolved.ok) {
    return (
      <section className="space-y-2">
        <h2 className="font-mono text-2xl font-bold break-all">{value}</h2>
        <p role="alert" className="text-leak">
          {kind in KIND_LABELS ? `${labelOf(kind)} lookups don't accept this value.` : "The app can't look this up."}
        </p>
        {resolved.suggestions.length > 0 && (
          <p className="text-ink-soft">
            Open it as: <TargetLinks targets={resolved.suggestions} />
          </p>
        )}
      </section>
    );
  }
  return <TargetView key={targetKey(resolved.target)} target={resolved.target} alternatives={resolved.alternatives} />;
}

const savedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
const isActive = (job: Job) => job.status === "starting" || job.status === "running";
const sameJob = (job: Job, entry: HistoryEntry) =>
  entry.source.type === "job" && entry.source.kind === job.kind && JSON.stringify(entry.params) === JSON.stringify(job.params);

function useSavedResults(target: Candidate) {
  const { store } = useHistory();
  const runs = useTargetRunsStore();
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: [...HISTORY_KEY, "target", targetKey(target)], queryFn: () => store.forTarget(target) });
  useEffect(() => {
    if (!saved.data) return;
    const items: RunItem[] = [];
    for (const entry of saved.data) {
      if (entry.source.type !== "lookup") continue;
      const item = { lookup: entry.source.lookup, params: entry.params };
      if (queryClient.getQueryData(lookupKey(item)) === undefined) queryClient.setQueryData(lookupKey(item), { ok: true, data: entry.data, quotaRemaining: null });
      items.push(item);
    }
    runs.add(target, items);
  }, [saved.data, queryClient, runs, target]);
  return { saved: saved.data ?? [], loaded: !saved.isPending };
}

function SavedResult({ entry, open }: { entry: HistoryEntry; open: boolean }) {
  return (
    <article aria-label={`${entry.title} for ${entry.target.value}`} className="border border-rule bg-sheet">
      <details open={open} className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-4 px-4 py-2 group-open:border-b group-open:border-rule hover:bg-paper">
          <h3 className="font-semibold">
            {entry.title} <span className="font-mono font-normal">{entry.target.value}</span>
          </h3>
          <p className="flex flex-wrap gap-x-4 text-sm text-ink-soft">
            <span>{summarize(sourceId(entry.source), entry.data) ?? "Answer received"}</span>
            <span>Saved {savedDate.format(entry.savedAt)}</span>
          </p>
        </summary>
        <div className="p-4">
          <CardFor endpointId={sourceId(entry.source)} data={entry.data} />
        </div>
        <footer className="flex flex-wrap gap-x-6 border-t border-rule px-4 py-2 text-sm text-ink-soft">
          <ExportButtons subject={entry.target} title={entry.title} data={entry.data} />
        </footer>
      </details>
    </article>
  );
}

function useSources(runs: RunItem[], jobs: Job[], savedJobs: HistoryEntry[]) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const results = useQueries({ queries: runs.map((item) => lookupQuery(client, queryClient, item)) });
  const signature = results.map((r) => r.dataUpdatedAt).join(",");
  return useMemo(() => {
    const sources: LeadSource[] = [];
    runs.forEach((item, i) => {
      const result = results[i]?.data;
      if (result?.ok) sources.push({ endpointId: item.lookup.endpointId, title: item.lookup.title, data: result.data });
    });
    for (const job of jobs) if (job.data !== undefined) sources.push({ endpointId: job.kind, title: JOB_TITLES[job.kind], data: job.data });
    for (const entry of savedJobs) sources.push({ endpointId: sourceId(entry.source), title: entry.title, data: entry.data });
    return sources;
  }, [runs, jobs, savedJobs, signature]);
}

function TargetView({ target, alternatives }: { target: Candidate; alternatives: Candidate[] }) {
  const runs = useTargetRuns(target);
  const allJobs = useJobs();
  const { saved, loaded } = useSavedResults(target);
  const savedJobEntries = useMemo(() => saved.filter((e) => e.source.type === "job"), [saved]);
  const jobs = useMemo(
    () => allJobs.filter((j) => j.label === target.value && !(j.data === undefined && !isActive(j) && savedJobEntries.some((e) => sameJob(j, e)))),
    [allJobs, target.value, savedJobEntries],
  );
  const savedJobs = useMemo(
    () => savedJobEntries.filter((e) => !jobs.some((j) => sameJob(j, e) && (j.data !== undefined || isActive(j)))),
    [savedJobEntries, jobs],
  );
  const ran = new Set(runs.map((item) => item.lookup.key));
  const choice = usePlanChoice(target, (lookup) =>
    lookup.job ? jobs.some((j) => j.kind === lookup.job) || savedJobs.some((e) => sourceId(e.source) === lookup.job) : ran.has(lookup.key),
  );
  const startRun = useStartRun();
  const [problem, setProblem] = useState<string | null>(null);
  const sources = useSources(runs, jobs, savedJobs);
  const leads = useMemo(() => collectLeads(target, sources), [target, sources]);
  const people = useMemo(() => (target.kind === "domain" ? collectPeople(sources) : null), [target.kind, sources]);
  const label = KIND_LABELS[target.kind];
  const single = jobs.length + savedJobs.length + runs.length === 1;

  function submit(event: FormEvent) {
    event.preventDefault();
    const built = choice.build();
    if (!built.ok) return setProblem(built.problem);
    setProblem(null);
    startRun(target, built.items);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-10">
        <header className="space-y-1">
          <h2 className="font-mono text-2xl font-bold break-all">{target.value}</h2>
          <p className="mt-1 text-ink-soft">
            <span className="marker font-semibold text-ink">{label}</span>
            {alternatives.length > 0 && (
              <>
                {" "}
                Also open it as: <TargetLinks targets={alternatives} />
              </>
            )}
          </p>
          {saved.length > 0 && (
            <p className="flex flex-wrap gap-x-5 text-sm text-ink-soft">
              <span>{saved.length === 1 ? "1 saved result" : `${saved.length} saved results`}</span>
              <button
                type="button"
                onClick={() => download(exportFileName(target, "json"), "application/json", targetJson(target, saved, Date.now()))}
                className="underline underline-offset-2 hover:text-ink"
              >
                Export all as JSON
              </button>
              <button type="button" onClick={() => download(exportFileName(target, "csv"), "text/csv", targetCsv(saved))} className="underline underline-offset-2 hover:text-ink">
                Export all as CSV
              </button>
            </p>
          )}
        </header>

        {people && loaded && (
          <PeoplePanel domain={target.value} people={people.people} mentions={people.mentions} deepSearched={sources.some((s) => s.endpointId === "breach_search")} />
        )}

        {target.kind === "email" && <IdentityPanel email={target.value} own={sources} />}

        <form onSubmit={submit} noValidate aria-label="Lookups for this target" className="space-y-4">
          {choice.endpoints.data && choice.plan.length === 0 && <p className="text-ink-soft">Your key has no lookups for this kind of input.</p>}
          <PlanChecklist choice={choice} legend="Each ticked lookup counts as one against your daily quota." />
          <PurposeField choice={choice} />
          {problem && (
            <p role="alert" className="text-leak">
              {problem}
            </p>
          )}
          {choice.plan.length > 0 && (
            <button type="submit" className="rounded-sm bg-ink px-5 py-2 font-semibold text-sheet hover:bg-ink/90">
              Run {plural(choice.chosen.length)}
            </button>
          )}
        </form>

        <section aria-labelledby="results-title" className="space-y-4">
          <h3 id="results-title" className="text-lg font-bold tracking-tight">
            Results
          </h3>
          {runs.length === 0 && jobs.length === 0 && savedJobs.length === 0 ? (
            <p className="text-ink-soft">Nothing has run for this target yet. Tick lookups above and run them.</p>
          ) : (
            <div className="space-y-4">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
              {savedJobs.map((entry) => (
                <SavedResult key={entry.id} entry={entry} open={single} />
              ))}
              {runs.map((item) => (
                <LookupResult key={item.lookup.key + JSON.stringify(item.params)} item={item} subject={target} open={single} />
              ))}
            </div>
          )}
        </section>
      </div>
      <LeadsPanel leads={leads} />
    </div>
  );
}
