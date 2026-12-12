import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { IDBFactory } from "fake-indexeddb";
import { indexedDbHistory } from "../history/indexeddb";
import { jobEntry, type HistoryStore } from "../history/store";
import { createApiClient } from "../api/client";
import { JOB_DEFINITIONS } from "../jobs/definitions";
import { createJobStore } from "../jobs/store";
import { createTargetRuns } from "../targets/runs";
import { ApiClientProvider } from "./ApiClientContext";
import { createHistory, HistoryProvider } from "./HistoryContext";
import { JobStoreProvider } from "./JobsContext";
import { TargetRunsProvider } from "./TargetRunsContext";

type Props = {
  fetchFn: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  path?: string;
  historyStore?: HistoryStore;
  children: ReactNode;
};

export const freshHistory = () => indexedDbHistory(new IDBFactory());

export function TestProviders({ fetchFn, path = "/", historyStore = freshHistory(), children }: Props) {
  const client = createApiClient(fetchFn as unknown as typeof fetch);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createHistory(historyStore, queryClient);
  let saved: string | null = null;
  const jobStore = createJobStore({
    client,
    definitions: JOB_DEFINITIONS,
    sleep: () => new Promise((resolve) => setTimeout(resolve, 0)),
    now: Date.now,
    storage: { load: () => saved, save: (value) => void (saved = value) },
    onSpend: () => undefined,
    onDone: (job) => {
      const entry = jobEntry(job, Date.now());
      if (entry) void history.record(entry);
    },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider client={client}>
        <HistoryProvider history={history}>
          <JobStoreProvider store={jobStore}>
            <TargetRunsProvider runs={createTargetRuns()}>
              <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
            </TargetRunsProvider>
          </JobStoreProvider>
        </HistoryProvider>
      </ApiClientProvider>
    </QueryClientProvider>
  );
}
