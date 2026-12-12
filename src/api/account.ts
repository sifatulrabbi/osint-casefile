import type { ApiClient, ApiResult } from "./client";

export type Account = {
  name: string;
  dailyLimit: number | null;
  usedToday: number;
  remainingToday: number | null;
  resetsInSeconds: number;
  rateLimitPerSecond: number;
};

type MeResponse = {
  name: string;
  daily_limit: number | null;
  used_today: number;
  remaining_today: number | null;
  resets_in_seconds: number;
  rate_limit_per_second: number;
};

export async function getAccount(client: ApiClient): Promise<ApiResult<Account>> {
  const result = await client.get<MeResponse>("/v1/me");
  if (!result.ok) return result;
  const me = result.data;
  return {
    ...result,
    data: {
      name: me.name,
      dailyLimit: me.daily_limit,
      usedToday: me.used_today,
      remainingToday: me.remaining_today,
      resetsInSeconds: me.resets_in_seconds,
      rateLimitPerSecond: me.rate_limit_per_second,
    },
  };
}
