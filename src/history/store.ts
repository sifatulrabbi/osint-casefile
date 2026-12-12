import { JOB_TITLES, type JobKind } from "../jobs/definitions";
import type { Job } from "../jobs/store";
import type { Candidate } from "../search/detect";
import type { PlannedLookup, RunItem } from "../search/plan";
import { targetKey } from "../targets/runs";

export type HistorySource = { type: "lookup"; lookup: PlannedLookup } | { type: "job"; kind: JobKind };

export type HistoryEntry = {
  id: string;
  target: Candidate;
  title: string;
  params: Record<string, string>;
  source: HistorySource;
  savedAt: number;
  data: unknown;
};

export type TargetSummary = { target: Candidate; results: number; lastSavedAt: number };

export type HistoryStore = {
  save(entry: HistoryEntry): Promise<void>;
  forTarget(target: Candidate): Promise<HistoryEntry[]>;
  targets(): Promise<TargetSummary[]>;
  removeTarget(target: Candidate): Promise<void>;
  clear(): Promise<void>;
};

export const entryId = (target: Candidate, endpointId: string, params: Record<string, string>) =>
  `${targetKey(target)}\u0000${endpointId}\u0000${JSON.stringify(params)}`;

export const lookupEntry = (target: Candidate, { lookup, params }: RunItem, data: unknown, savedAt: number): HistoryEntry => ({
  id: entryId(target, lookup.endpointId, params),
  target,
  title: lookup.title,
  params,
  source: { type: "lookup", lookup },
  savedAt,
  data,
});

export const jobEntry = (job: Job, savedAt: number): HistoryEntry | null =>
  job.target && job.data !== undefined
    ? { id: entryId(job.target, job.kind, job.params), target: job.target, title: JOB_TITLES[job.kind], params: job.params, source: { type: "job", kind: job.kind }, savedAt, data: job.data }
    : null;

export const sourceId = (source: HistorySource) => (source.type === "lookup" ? source.lookup.endpointId : source.kind);
