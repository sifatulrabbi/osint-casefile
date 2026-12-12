import { describe, expect, test } from "bun:test";
import { throttleFetch } from "./throttle";

function fakeClock() {
  let t = 1_000_000;
  return { now: () => t, sleep: async (ms: number) => void (t += ms), advance: (ms: number) => void (t += ms) };
}

function recordingFetch(clock: ReturnType<typeof fakeClock>, responses: Array<() => Response | Promise<Response>> = []) {
  const starts: number[] = [];
  const fetchFn = async () => {
    starts.push(clock.now());
    const next = responses.shift();
    return next ? next() : new Response("{}");
  };
  return { fetchFn: fetchFn as unknown as typeof fetch, starts };
}

describe("throttleFetch", () => {
  test("spaces back-to-back requests by the interval", async () => {
    const clock = fakeClock();
    const { fetchFn, starts } = recordingFetch(clock);
    const throttled = throttleFetch(fetchFn, { minIntervalMs: 1100, ...clock });
    await Promise.all([throttled("/a"), throttled("/b"), throttled("/c")]);
    expect(starts.map((s) => s - starts[0]!)).toEqual([0, 1100, 2200]);
  });

  test("does not wait when the previous request was long ago", async () => {
    const clock = fakeClock();
    const { fetchFn, starts } = recordingFetch(clock);
    const throttled = throttleFetch(fetchFn, { minIntervalMs: 1100, ...clock });
    await throttled("/a");
    clock.advance(5000);
    await throttled("/b");
    expect(starts[1]! - starts[0]!).toBe(5000);
  });

  test("retries a 429 once after Retry-After", async () => {
    const clock = fakeClock();
    const { fetchFn, starts } = recordingFetch(clock, [
      () => new Response("{}", { status: 429, headers: { "Retry-After": "3" } }),
      () => new Response('{"ok":1}', { status: 200 }),
    ]);
    const response = await throttleFetch(fetchFn, { minIntervalMs: 1100, ...clock })("/a");
    expect(response.status).toBe(200);
    expect(starts[1]! - starts[0]!).toBe(3000);
  });

  test("gives up after a second 429", async () => {
    const clock = fakeClock();
    const limited = () => new Response("{}", { status: 429, headers: { "Retry-After": "1" } });
    const { fetchFn, starts } = recordingFetch(clock, [limited, limited, limited]);
    const response = await throttleFetch(fetchFn, { minIntervalMs: 1100, ...clock })("/a");
    expect(response.status).toBe(429);
    expect(starts).toHaveLength(2);
  });

  test("a failed request does not block the ones behind it", async () => {
    const clock = fakeClock();
    const { fetchFn, starts } = recordingFetch(clock, [() => Promise.reject(new TypeError("offline"))]);
    const throttled = throttleFetch(fetchFn, { minIntervalMs: 1100, ...clock });
    const [first, second] = await Promise.allSettled([throttled("/a"), throttled("/b")]);
    expect(first.status).toBe("rejected");
    expect(second.status).toBe("fulfilled");
    expect(starts).toHaveLength(2);
  });
});
