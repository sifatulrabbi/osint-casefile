import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ApiClient } from "../api/client";
import { CardFor, hasCard } from "../cards/cards";
import type { RunItem } from "../search/plan";
import { summarize } from "../targets/summary";
import { useApiClient } from "./ApiClientContext";
import { ExportButtons } from "./ExportButtons";
import { ApiErrorNotice } from "./ApiErrorNotice";
import { JsonView } from "./JsonView";

export const lookupKey = ({ lookup, params }: RunItem) => ["lookup", lookup.endpointId, params];

export function lookupQuery(client: ApiClient, queryClient: QueryClient, item: RunItem) {
  const { lookup, params } = item;
  return {
    queryKey: lookupKey(item),
    queryFn: async () => {
      const result = await client.get<unknown>(lookup.path, params);
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      return result;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  };
}

export function useLookup(item: RunItem) {
  return useQuery(lookupQuery(useApiClient(), useQueryClient(), item));
}

export function LookupResult({ item, subject, open }: { item: RunItem; subject: { kind: string; value: string }; open: boolean }) {
  const query = useLookup(item);
  const result = query.data;
  const carded = result?.ok === true && hasCard(item.lookup.endpointId, result.data);
  const status = query.isPending ? "Waiting in line" : result?.ok ? (summarize(item.lookup.endpointId, result.data) ?? "Answer received") : "Failed";

  return (
    <article aria-label={item.lookup.title} className="border border-rule bg-sheet">
      <details open={open} className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-4 px-4 py-2 group-open:border-b group-open:border-rule hover:bg-paper">
          <h3 className="font-semibold">{item.lookup.title}</h3>
          <p className={`text-sm ${status === "Failed" ? "text-leak" : "text-ink-soft"}`}>{status}</p>
        </summary>
        <div className="p-4">
          {query.isPending && <p className="text-sm text-ink-soft">Requests go out one per second.</p>}
          {result && !result.ok && <ApiErrorNotice error={result.error} />}
          {result?.ok && (carded ? <CardFor endpointId={item.lookup.endpointId} data={result.data} /> : <JsonView value={result.data} />)}
        </div>
        {result?.ok && (
          <footer className="flex flex-wrap items-start gap-x-6 border-t border-rule px-4 py-2 text-sm text-ink-soft">
            {carded && (
              <details className="min-w-0 basis-full">
                <summary className="cursor-pointer hover:text-ink">Raw answer</summary>
                <div className="mt-2 overflow-x-auto">
                  <JsonView value={result.data} />
                </div>
              </details>
            )}
            <ExportButtons subject={subject} title={item.lookup.title} data={result.data} />
          </footer>
        )}
      </details>
    </article>
  );
}
