import { useQuery } from "@tanstack/react-query";
import { getAccount } from "../api/account";
import { useApiClient } from "./ApiClientContext";
import { formatDuration, formatUsage } from "./format";
import { useNow } from "./useNow";

const REFRESH_MS = 60_000;

function keyProblem(code: string): string {
  if (code === "api_key_required" || code === "invalid_api_key") {
    return "Check OSINT_API_KEY in .env, then restart the dev server.";
  }
  if (code === "network_error") return "Check that the dev server is running and you are online.";
  return "Try again in a moment.";
}

export function QuotaBar() {
  const client = useApiClient();
  const now = useNow(30_000);
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccount(client),
    refetchInterval: REFRESH_MS,
  });

  if (account.isPending) {
    return <p className="text-sm text-ink-soft">Checking your API key…</p>;
  }

  const result = account.data;
  if (!result || !result.ok) {
    const error = result?.ok === false ? result.error : { code: "network_error", message: "No answer from the API" };
    return (
      <p role="alert" className="text-sm text-leak">
        The API refused the request: {error.message}. {keyProblem(error.code)}
      </p>
    );
  }

  const { name, usedToday, dailyLimit, resetsInSeconds, rateLimitPerSecond } = result.data;
  const secondsLeft = resetsInSeconds - (now - account.dataUpdatedAt) / 1000;
  return (
    <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
      <div className="flex gap-1.5">
        <dt className="text-ink-soft">Key</dt>
        <dd className="font-mono">{name}</dd>
      </div>
      <div className="flex gap-1.5">
        <dt className="sr-only">Usage</dt>
        <dd>
          <span className="marker font-semibold">{formatUsage({ usedToday, dailyLimit })}</span>
        </dd>
      </div>
      <div className="flex gap-1.5">
        <dt className="text-ink-soft">Resets in</dt>
        <dd>{formatDuration(secondsLeft)}</dd>
      </div>
      <div className="flex gap-1.5">
        <dt className="text-ink-soft">Rate limit</dt>
        <dd>{rateLimitPerSecond} per second</dd>
      </div>
    </dl>
  );
}
