import type { ApiClient, ApiError, ApiResult } from "../api/client";

export type JobKind = "breach_search" | "footprint";

export const JOB_TITLES: Record<JobKind, string> = { breach_search: "Deep breach search", footprint: "Footprint" };
export type JobProgress = { done: number; total: number };
export type JobReading = { status: "running" | "done" | "failed"; progress?: JobProgress; message?: string };
export type StartResult = { ok: true; ref: string } | { ok: false; error: ApiError };

export type JobDefinition = {
  pollEveryMs: number;
  start: (client: ApiClient, params: Record<string, string>) => Promise<StartResult>;
  poll: (client: ApiClient, ref: string) => Promise<ApiResult<unknown>>;
  read: (data: unknown) => JobReading;
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : undefined);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

const malformed = (message: string): StartResult => ({ ok: false, error: { status: 200, code: "invalid_response", message } });
const failed = (status: unknown): JobReading => ({ status: "failed", message: `The API reported the job as ${text(status) ?? "unknown"}.` });

const BREACH_POLL_PATH = /^\/v1\/breach\/search\/[A-Za-z0-9_-]+$/;
const FOOTPRINT_RUNNING = new Set(["running", "queued", "pending", "processing", "started"]);
const FOOTPRINT_DONE = new Set(["done", "completed", "finished"]);

const breachSearch: JobDefinition = {
  pollEveryMs: 3000,
  async start(client, params) {
    const result = await client.post<unknown>("/v1/breach/search", params);
    if (!result.ok) return result;
    const poll = isObj(result.data) ? text(result.data.poll) : undefined;
    if (!poll || !BREACH_POLL_PATH.test(poll)) return malformed("The API did not return a usable poll path for the deep breach search.");
    return { ok: true, ref: poll };
  },
  poll: (client, ref) => client.get<unknown>(ref),
  read(data) {
    if (!isObj(data)) return failed(undefined);
    const sources = isObj(data.sources) ? Object.values(data.sources).filter(isObj) : [];
    const progress = sources.length ? { done: sources.filter((s) => s.status === "completed").length, total: sources.length } : undefined;
    const withProgress = (status: JobReading["status"]): JobReading => (progress ? { status, progress } : { status });
    if (data.status === "completed") return withProgress("done");
    if (data.status === "running" || data.status === "queued" || data.status === "pending") return withProgress("running");
    return failed(data.status);
  },
};

const footprint: JobDefinition = {
  pollEveryMs: 3000,
  async start(client, params) {
    const result = await client.get<unknown>("/v1/footprint/create-task", params);
    if (!result.ok) return result;
    const taskId = isObj(result.data) ? text(result.data.task_id) : undefined;
    return taskId ? { ok: true, ref: taskId } : malformed("The API did not return a task id for the footprint.");
  },
  poll: (client, ref) => client.get<unknown>("/v1/footprint/get-task", { id: ref }),
  read(data) {
    if (!isObj(data)) return failed(undefined);
    const stats = isObj(data.stats) ? data.stats : {};
    const done = count(stats.checked);
    const total = count(stats.total_modules);
    const progress = done !== undefined && total ? { done, total } : undefined;
    const status = text(data.status) ?? "";
    if (FOOTPRINT_DONE.has(status)) return progress ? { status: "done", progress } : { status: "done" };
    if (FOOTPRINT_RUNNING.has(status)) return progress ? { status: "running", progress } : { status: "running" };
    return failed(data.status);
  },
};

export const JOB_DEFINITIONS: Record<JobKind, JobDefinition> = { breach_search: breachSearch, footprint };
