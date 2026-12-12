import { describe, expect, test } from "bun:test";
import { createApiClient } from "./client";
import { getAccount } from "./account";
import me from "./fixtures/me.json";

const clientReturning = (body: unknown, status = 200) =>
  createApiClient((async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch);

describe("getAccount", () => {
  test("maps the recorded /v1/me answer of an uncapped key", async () => {
    const result = await getAccount(clientReturning(me));
    expect(result).toEqual({
      ok: true,
      quotaRemaining: null,
      data: { name: "internal-test", dailyLimit: null, usedToday: 0, remainingToday: null, resetsInSeconds: 69151, rateLimitPerSecond: 1 },
    });
  });

  test("maps a capped key", async () => {
    const result = await getAccount(
      clientReturning({ name: "k", daily_limit: 200, used_today: 12, remaining_today: 188, resets_in_seconds: 60, rate_limit_per_second: 2 }),
    );
    expect(result.ok && result.data).toMatchObject({ dailyLimit: 200, usedToday: 12, remainingToday: 188, rateLimitPerSecond: 2 });
  });

  test("passes API errors through", async () => {
    const result = await getAccount(clientReturning({ error: "invalid_api_key", message: "Key unknown" }, 403));
    expect(result.ok).toBe(false);
  });
});
