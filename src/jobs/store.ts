import type { ApiClient, ApiError } from "../api/client";
import type { Candidate } from "../search/detect";
import type { JobDefinition, JobKind, JobProgress } from "./definitions";

export type JobStatus = "starting" | "running" | "done" | "failed" | "expired";
export type JobError = Partial<ApiError> & { message: string };

export type Job = {
  id: string;
  kind: JobKind;
  label: string;
  target?: Candidate;
  params: Record<string, string>;
  startedAt: number;
  status: JobStatus;
  ref?: string;
  progress?: JobProgress;
  data?: unknown;
  error?: JobError;
  finishedAt?: number;
};

export type JobStorage = { load(): string | null; save(value: string): void };

export type JobStoreDeps = {
  client: ApiClient;
  definitions: Record<JobKind, JobDefinition>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  storage: JobStorage;
  onSpend: () => void;
  onDone?: (job: Job) => void;
};

export const API_KEEPS_JOBS_MS = 30 * 60 * 1000;
const MAX_FAILURES_IN_A_ROW = 5;
const EXPIRED: JobError = { message: "The API no longer has this job. It keeps jobs for 30 minutes." };

const isTransient = (error: ApiError) => error.status === 0 || error.status === 429 || error.status >= 500;
const isTerminal = (status: JobStatus) => status === "done" || status === "failed" || status === "expired";

function restore(raw: string | null, definitions: Record<string, JobDefinition>): Job[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (j): j is Job =>
      typeof j === "object" && j !== null && typeof j.id === "string" && j.kind in definitions && typeof j.label === "string" &&
      typeof j.startedAt === "number" && typeof j.status === "string" && typeof j.params === "object" && j.params !== null,
  );
}

export function createJobStore({ client, definitions, sleep, now, storage, onSpend, onDone }: JobStoreDeps) {
  let jobs: Job[] = [];
  let counter = 0;
  const listeners = new Set<() => void>();

  const find = (id: string) => jobs.find((j) => j.id === id);

  function commit(next: Job[]) {
    jobs = next;
    storage.save(JSON.stringify(jobs.map(({ data: _data, ...saved }) => saved)));
    for (const listener of listeners) listener();
  }

  function update(id: string, patch: Partial<Job>) {
    commit(jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }

  function finish(id: string, status: JobStatus, error?: JobError) {
    update(id, error ? { status, error, finishedAt: now() } : { status, finishedAt: now() });
  }

  async function follow(id: string) {
    let failures = 0;
    for (;;) {
      const job = find(id);
      if (!job?.ref) return;
      const definition = definitions[job.kind];
      const wasDone = job.status === "done";
      const result = await definition.poll(client, job.ref);
      if (!find(id)) return;
      if (!result.ok) {
        if (wasDone) return;
        if (result.error.status === 404) return finish(id, "expired", EXPIRED);
        if (!isTransient(result.error) || ++failures >= MAX_FAILURES_IN_A_ROW) return finish(id, "failed", result.error);
        await sleep(definition.pollEveryMs);
        continue;
      }
      failures = 0;
      const reading = definition.read(result.data);
      const patch: Partial<Job> = { data: result.data, progress: reading.progress };
      if (reading.status === "running") {
        update(id, { ...patch, status: "running" });
        await sleep(definition.pollEveryMs);
        continue;
      }
      if (wasDone) return update(id, patch);
      update(id, { ...patch, status: reading.status, finishedAt: now(), ...(reading.message ? { error: { message: reading.message } } : {}) });
      const finished = find(id);
      if (finished?.status === "done") onDone?.(finished);
      return;
    }
  }

  async function begin(id: string) {
    const job = find(id)!;
    const started = await definitions[job.kind].start(client, job.params);
    onSpend();
    if (!find(id)) return;
    if (!started.ok) return finish(id, "failed", started.error);
    update(id, { ref: started.ref, status: "running" });
    await follow(id);
  }

  const restored = restore(storage.load(), definitions).map((job): Job => {
    const fresh = now() - job.startedAt < API_KEEPS_JOBS_MS;
    if (job.status === "starting" || job.status === "running") {
      if (!fresh) return { ...job, status: "expired", error: EXPIRED, finishedAt: job.finishedAt ?? now() };
      if (!job.ref) return { ...job, status: "failed", error: { message: "The page closed before the API accepted the job." }, finishedAt: now() };
    }
    return job;
  });
  commit(restored);
  for (const job of restored) {
    if (job.ref && (job.status === "running" || job.status === "done") && now() - job.startedAt < API_KEEPS_JOBS_MS) void follow(job.id);
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot: () => jobs,
    start(kind: JobKind, label: string, params: Record<string, string>, target?: Candidate) {
      const id = `job-${now()}-${++counter}`;
      commit([{ id, kind, label, ...(target ? { target } : {}), params, startedAt: now(), status: "starting" }, ...jobs]);
      void begin(id);
      return id;
    },
    remove(id: string) {
      commit(jobs.filter((j) => j.id !== id));
    },
    isTerminal,
  };
}

export type JobStore = ReturnType<typeof createJobStore>;
