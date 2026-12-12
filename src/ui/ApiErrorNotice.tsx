import type { ApiError } from "../api/client";

export function ApiErrorNotice({ error }: { error: ApiError }) {
  return (
    <div role="alert" className="border-l-4 border-leak bg-sheet px-4 py-3">
      <p className="font-semibold text-leak">{error.message}</p>
      <p className="mt-1 text-sm text-ink-soft">
        {error.status ? `HTTP ${error.status}, ` : ""}
        <span className="font-mono">{error.code}</span>
        {error.requestId && (
          <>
            , request <span className="font-mono">{error.requestId}</span>
          </>
        )}
      </p>
    </div>
  );
}
