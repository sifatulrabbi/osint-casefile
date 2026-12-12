import { describe, expect, test } from "bun:test";
import { createApiClient } from "../api/client";
import { JOB_DEFINITIONS } from "./definitions";

const fixture = async (name: string) => Bun.file(`${import.meta.dir}/../api/fixtures/${name}.json`).json();

function clientAnswering(body: unknown, status = 200) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return Response.json(body, { status });
  };
  return { client: createApiClient(fetchFn as typeof fetch), calls };
}

describe("deep breach search", () => {
  const def = JOB_DEFINITIONS.breach_search;

  test("starts with a POST and polls the path the API returns", async () => {
    const { client, calls } = clientAnswering(await fixture("breach_search_create"), 202);
    expect(await def.start(client, { query: "test@example.com", type: "email" })).toEqual({ ok: true, ref: "/v1/breach/search/job_fixture" });
    expect(calls[0]?.init?.method).toBe("POST");
    await def.poll(client, "/v1/breach/search/job_fixture");
    expect(calls[1]?.url).toBe("/api/v1/breach/search/job_fixture");
  });

  test("refuses a poll path outside the breach search", async () => {
    const { client } = clientAnswering({ id: "x", poll: "/v1/me", status: "running" }, 202);
    const started = await def.start(client, { query: "a" });
    expect(started.ok).toBe(false);
  });

  test("reads progress per source, then completion", async () => {
    expect(def.read(await fixture("breach_search_running"))).toEqual({ status: "running", progress: { done: 2, total: 4 } });
    expect(def.read(await fixture("breach_search_completed"))).toEqual({ status: "done", progress: { done: 4, total: 4 } });
    expect(def.read({ status: "failed" })).toEqual({ status: "failed", message: "The API reported the job as failed." });
  });
});

describe("footprint", () => {
  const def = JOB_DEFINITIONS.footprint;

  test("starts with the create call and polls by task id", async () => {
    const { client, calls } = clientAnswering(await fixture("footprint_create"));
    expect(await def.start(client, { query: "torvalds", type: "username" })).toEqual({ ok: true, ref: "task_fixture" });
    expect(calls[0]?.url).toBe("/api/v1/footprint/create-task?query=torvalds&type=username");
    await def.poll(client, "task_fixture");
    expect(calls[1]?.url).toBe("/api/v1/footprint/get-task?id=task_fixture");
  });

  test("reads sites checked out of total, then done", async () => {
    const running = await fixture("footprint_running");
    expect(def.read(running)).toEqual({ status: "running", progress: { done: running.stats.checked, total: 2550 } });
    expect(def.read(await fixture("footprint_create"))).toEqual({ status: "running", progress: { done: 0, total: 2550 } });
    expect(def.read(await fixture("footprint_done"))).toEqual({ status: "done", progress: { done: 2550, total: 2550 } });
    expect(def.read({ status: "error" })).toEqual({ status: "failed", message: "The API reported the job as error." });
  });

  test("a create answer without a task id is an error", async () => {
    const { client } = clientAnswering({ status: "queued" });
    expect((await def.start(client, { query: "x" })).ok).toBe(false);
  });
});
