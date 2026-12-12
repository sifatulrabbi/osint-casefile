export type ThrottleOptions = {
  minIntervalMs: number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

export function throttleFetch(fetchFn: typeof fetch, { minIntervalMs, now, sleep }: ThrottleOptions): typeof fetch {
  let nextStartAt = 0;
  let queue: Promise<void> = Promise.resolve();

  function waitForTurn(): Promise<void> {
    const turn = queue.then(async () => {
      const wait = nextStartAt - now();
      if (wait > 0) await sleep(wait);
      nextStartAt = now() + minIntervalMs;
    });
    queue = turn;
    return turn;
  }

  async function throttled(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    await waitForTurn();
    const response = await fetchFn(input, init);
    if (response.status !== 429) return response;
    const retryAfterSeconds = Number(response.headers.get("Retry-After"));
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
      nextStartAt = Math.max(nextStartAt, now() + retryAfterSeconds * 1000);
    }
    await waitForTurn();
    return fetchFn(input, init);
  }

  return throttled as typeof fetch;
}

export const realClock = {
  now: () => Date.now(),
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};
