import { describe, expect, test } from "bun:test";
import type { ApiClient, ApiResult } from "../api/client";
import type { JobDefinition, JobKind, StartResult } from "./definitions";
import { createJobStore, type Job, type JobStorage } from "./store";

const client = {} as ApiClient;
const ok = (data: unknown): ApiResult<unknown> => ({ ok: true, data, quotaRemaining: null });
const fail = (status: number, code = "x"): ApiResult<unknown> => ({ ok: false, error: { status, code, message: code } });

function scriptedJob(started: StartResult, polls: ApiResult<unknown>[]) {
  const calls = { start: 0, poll: [] as string[] };
  const def: JobDefinition = {
    pollEveryMs: 3000,
    start: async () => (calls.start++, started),
    poll: async (_c, ref) => (calls.poll.push(ref), polls.shift() ?? ok({ status: "running" })),
    read: (data) => {
      const status = (data as { status: string }).status;
      return status === "done" ? { status: "done", progress: { done: 2, total: 2 } } : { status: "running", progress: { done: 1, total: 2 } };
    },
  };
  return { def, calls };
}

function memoryStorage(initial?: string): JobStorage & { value: string | null } {
  return {
    value: initial ?? null,
    load() {
      return this.value;
    },
    save(value) {
      this.value = value;
    },
  };
}

function setup(def: JobDefinition, options: { storage?: JobStorage; now?: number } = {}) {
  const slept: number[] = [];
  let spent = 0;
  const finished: Job[] = [];
  const store = createJobStore({
    client,
    definitions: { breach_search: def, footprint: def } as Record<JobKind, JobDefinition>,
    sleep: (ms) => (slept.push(ms), new Promise<void>((r) => setTimeout(r, 0))),
    now: () => options.now ?? 1_000_000,
    storage: options.storage ?? memoryStorage(),
    onSpend: () => void spent++,
    onDone: (job) => void finished.push(job),
  });
  return { store, slept, spent: () => spent, finished };
}

async function until(check: () => boolean) {
  for (let i = 0; i < 500 && !check(); i++) await new Promise((r) => setTimeout(r, 0));
  expect(check()).toBe(true);
}

describe("job store", () => {
  test("hands a finished job with its target to onDone once, and not again after a reload re-reads it", async () => {
    const storage = memoryStorage();
    const first = scriptedJob({ ok: true, ref: "ref-1" }, [ok({ status: "done", rows: 2 })]);
    const { store, finished } = setup(first.def, { storage });
    store.start("footprint", "torvalds", { query: "torvalds" }, { kind: "username", value: "torvalds" });
    await until(() => finished.length === 1);
    expect(finished[0]).toMatchObject({ kind: "footprint", status: "done", target: { kind: "username", value: "torvalds" }, data: { status: "done", rows: 2 } });

    const second = scriptedJob({ ok: true, ref: "unused" }, [ok({ status: "done", rows: 2 })]);
    const reloaded = setup(second.def, { storage });
    await until(() => second.calls.poll.length === 1 && reloaded.store.getSnapshot()[0]?.data !== undefined);
    expect(reloaded.finished).toEqual([]);
  });

  test("starts a job, polls until done and keeps the latest answer", async () => {
    const { def, calls } = scriptedJob({ ok: true, ref: "ref-1" }, [ok({ status: "running", rows: 1 }), ok({ status: "done", rows: 2 })]);
    const { store, slept, spent } = setup(def);
    const id = store.start("footprint", "torvalds", { query: "torvalds" });
    expect(store.getSnapshot()[0]).toMatchObject({ id, kind: "footprint", label: "torvalds", status: "starting" });
    await until(() => store.getSnapshot()[0]?.status === "done");
    expect(store.getSnapshot()[0]).toMatchObject({ ref: "ref-1", data: { status: "done", rows: 2 }, progress: { done: 2, total: 2 }, finishedAt: 1_000_000 });
    expect(calls).toEqual({ start: 1, poll: ["ref-1", "ref-1"] });
    expect(slept).toEqual([3000]);
    expect(spent()).toBe(1);
  });

  test("a refused start fails the job without polling", async () => {
    const { def, calls } = scriptedJob({ ok: false, error: { status: 403, code: "endpoint_not_allowed", message: "Not on your key" } }, []);
    const { store, spent } = setup(def);
    store.start("breach_search", "a@b.co", { query: "a@b.co" });
    await until(() => store.getSnapshot()[0]?.status === "failed");
    expect(store.getSnapshot()[0]?.error?.message).toBe("Not on your key");
    expect(calls.poll).toEqual([]);
    expect(spent()).toBe(1);
  });

  test("a job the API no longer knows is expired", async () => {
    const { def } = scriptedJob({ ok: true, ref: "r" }, [fail(404, "job_not_found")]);
    const { store } = setup(def);
    store.start("footprint", "x", {});
    await until(() => store.getSnapshot()[0]?.status === "expired");
  });

  test("retries passing network and server errors, gives up after five in a row", async () => {
    const flaky = scriptedJob({ ok: true, ref: "r" }, [fail(0), fail(502), ok({ status: "done" })]);
    const first = setup(flaky.def);
    first.store.start("footprint", "x", {});
    await until(() => first.store.getSnapshot()[0]?.status === "done");

    const broken = scriptedJob({ ok: true, ref: "r" }, [fail(500), fail(500), fail(500), fail(500), fail(500), ok({ status: "done" })]);
    const second = setup(broken.def);
    second.store.start("footprint", "x", {});
    await until(() => second.store.getSnapshot()[0]?.status === "failed");
    expect(broken.calls.poll).toHaveLength(5);
  });

  test("removing a job stops its polling", async () => {
    const { def, calls } = scriptedJob({ ok: true, ref: "r" }, []);
    const { store } = setup(def);
    const id = store.start("footprint", "x", {});
    await until(() => calls.poll.length >= 2);
    store.remove(id);
    const polled = calls.poll.length;
    await new Promise((r) => setTimeout(r, 5));
    expect(calls.poll.length).toBeLessThanOrEqual(polled + 1);
    expect(store.getSnapshot()).toEqual([]);
  });

  test("remembers jobs across reloads and resumes the ones the API still keeps", async () => {
    const storage = memoryStorage();
    const before = scriptedJob({ ok: true, ref: "kept" }, [ok({ status: "running" })]);
    const first = setup(before.def, { storage, now: 1_000_000 });
    first.store.start("footprint", "torvalds", { query: "torvalds" });
    await until(() => first.store.getSnapshot()[0]?.status === "running");
    expect(storage.value).not.toContain("\"data\"");

    const after = scriptedJob({ ok: true, ref: "unused" }, [ok({ status: "done" })]);
    const second = setup(after.def, { storage, now: 1_000_000 + 60_000 });
    await until(() => second.store.getSnapshot()[0]?.status === "done");
    expect(after.calls).toEqual({ start: 0, poll: ["kept"] });

    const later = scriptedJob({ ok: true, ref: "unused" }, []);
    const third = setup(later.def, { storage: memoryStorage(storage.value!.replace('"status":"done"', '"status":"running"')), now: 1_000_000 + 31 * 60_000 });
    expect(third.store.getSnapshot()[0]?.status).toBe("expired");
    expect(later.calls.poll).toEqual([]);
  });

  test("ignores unreadable saved state", () => {
    const { def } = scriptedJob({ ok: true, ref: "r" }, []);
    expect(setup(def, { storage: memoryStorage("{not json") }).store.getSnapshot()).toEqual([]);
    expect(setup(def, { storage: memoryStorage('[{"id":1}]') }).store.getSnapshot()).toEqual([]);
  });
});
