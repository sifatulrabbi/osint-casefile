import { CardFor } from "../cards/cards";
import { JOB_TITLES, type JobKind } from "../jobs/definitions";
import type { Job } from "../jobs/store";
import { ApiErrorNotice } from "./ApiErrorNotice";
import { ExportButtons } from "./ExportButtons";
import { formatElapsed } from "./format";
import { useJobs, useJobStore } from "./JobsContext";
import { useNow } from "./useNow";

const PROGRESS_UNIT: Record<JobKind, string> = { breach_search: "sources", footprint: "sites" };
const number = new Intl.NumberFormat("en-US");

function statusLine(job: Job, now: number): string {
  const elapsed = formatElapsed((job.finishedAt ?? now) - job.startedAt);
  switch (job.status) {
    case "starting":
      return "Starting";
    case "running":
      return job.progress
        ? `${number.format(job.progress.done)} of ${number.format(job.progress.total)} ${PROGRESS_UNIT[job.kind]} checked, ${elapsed}`
        : `Running, ${elapsed}`;
    case "done":
      return `Done in ${elapsed}`;
    case "failed":
      return "Failed";
    case "expired":
      return "Expired";
  }
}

export function JobCard({ job }: { job: Job }) {
  const store = useJobStore();
  const now = useNow(1000);
  const title = JOB_TITLES[job.kind];
  const active = job.status === "starting" || job.status === "running";
  const percent = job.progress && job.progress.total > 0 ? Math.round((job.progress.done / job.progress.total) * 100) : null;

  return (
    <article aria-label={`${title} for ${job.label}`} className="border border-rule bg-sheet">
      <header className="border-b border-rule px-4 py-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="font-semibold">
            {title} <span className="font-mono font-normal">{job.label}</span>
          </h3>
          <p className={`text-sm ${job.status === "failed" || job.status === "expired" ? "text-leak" : "text-ink-soft"}`}>{statusLine(job, now)}</p>
        </div>
        {active && (
          <div
            role="progressbar"
            aria-label={`${title} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? undefined}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule"
          >
            <div className="h-full bg-clear transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent ?? 4}%` }} />
          </div>
        )}
      </header>
      <div className="space-y-4 p-4">
        {job.error && (job.error.code ? <ApiErrorNotice error={{ status: 0, code: job.error.code, ...job.error }} /> : <p role="alert" className="text-leak">{job.error.message}</p>)}
        {job.data !== undefined && <CardFor endpointId={job.kind} data={job.data} />}
        {job.status === "starting" && <p className="text-sm text-ink-soft">Waiting for the API to accept the job.</p>}
        {job.status === "done" && job.data === undefined && (
          <p className="text-sm text-ink-soft">The results are no longer available. The API keeps jobs for 30 minutes.</p>
        )}
      </div>
      {(!active || job.data !== undefined) && (
        <footer className="flex flex-wrap gap-x-6 border-t border-rule px-4 py-2 text-sm text-ink-soft">
          {job.data !== undefined && <ExportButtons subject={job.target ?? { kind: "search", value: job.label }} title={title} data={job.data} />}
          {!active && (
            <button type="button" onClick={() => store.remove(job.id)} className="underline underline-offset-2 hover:text-ink">
              Remove
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export function JobById({ id }: { id: string }) {
  const job = useJobs().find((j) => j.id === id);
  return job ? <JobCard job={job} /> : <p className="text-ink-soft">This job was removed.</p>;
}
