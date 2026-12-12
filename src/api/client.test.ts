import { describe, expect, test } from "bun:test";
import { createApiClient } from "./client";

type Call = { url: string; init?: RequestInit };

function fakeFetch(response: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return response();
  };
  return { fetchFn: fetchFn as typeof fetch, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("get", () => {
  test("requests the path under /api with query params and returns the data", async () => {
    const { fetchFn, calls } = fakeFetch(() => json({ found: 2 }, 200, { "X-Quota-Remaining": "41" }));
    const result = await createApiClient(fetchFn).get("/v1/breach", { query: "a@b.co", type: "email" });
    expect(calls[0]?.url).toBe("/api/v1/breach?query=a%40b.co&type=email");
    expect(result).toEqual({ ok: true, data: { found: 2 }, quotaRemaining: 41 });
  });
});

describe("post", () => {
  test("sends a JSON body and reads errors the same way", async () => {
    const { fetchFn, calls } = fakeFetch(() => json({ id: "job-1", status: "running" }, 202));
    const result = await createApiClient(fetchFn).post("/v1/breach/search", { query: "a@b.co", type: "email" });
    expect(calls[0]?.url).toBe("/api/v1/breach/search");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(new Headers(calls[0]?.init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ query: "a@b.co", type: "email" });
    expect(result).toEqual({ ok: true, data: { id: "job-1", status: "running" }, quotaRemaining: null });
  });
});

describe("errors", () => {
  test("returns the documented error body with status", async () => {
    const { fetchFn } = fakeFetch(() =>
      json({ error: "endpoint_not_allowed", message: "Your key does not include this endpoint", request_id: "req_1" }, 403),
    );
    const result = await createApiClient(fetchFn).get("/v1/vin");
    expect(result).toEqual({
      ok: false,
      error: { status: 403, code: "endpoint_not_allowed", message: "Your key does not include this endpoint", requestId: "req_1" },
    });
  });

  test("carries Retry-After seconds on 429", async () => {
    const { fetchFn } = fakeFetch(() =>
      json({ error: "rate_limited", message: "Slow down", request_id: "req_2" }, 429, { "Retry-After": "3" }),
    );
    const result = await createApiClient(fetchFn).get("/v1/ip", { query: "1.1.1.1" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.retryAfterSeconds).toBe(3);
  });
});

describe("failures outside the documented error shape", () => {
  test("a network failure becomes a network_error result", async () => {
    const { fetchFn } = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    const result = await createApiClient(fetchFn).get("/v1/me");
    expect(result).toEqual({ ok: false, error: { status: 0, code: "network_error", message: "Failed to fetch" } });
  });

  test("an HTML error page becomes an error with the HTTP status", async () => {
    const { fetchFn } = fakeFetch(
      () => new Response("<html>Bad gateway</html>", { status: 502, statusText: "Bad Gateway", headers: { "content-type": "text/html" } }),
    );
    const result = await createApiClient(fetchFn).get("/v1/me");
    expect(result).toEqual({ ok: false, error: { status: 502, code: "http_502", message: "Bad Gateway" } });
  });

  test("a 200 that is not JSON is reported as invalid_response", async () => {
    const { fetchFn } = fakeFetch(() => new Response("not json", { status: 200 }));
    const result = await createApiClient(fetchFn).get("/v1/me");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_response");
  });
});
