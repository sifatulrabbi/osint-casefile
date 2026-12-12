import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import deep from "../api/fixtures/breach_search_domain.json";
import { AppRoutes } from "../App";
import type { Candidate } from "../search/detect";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { IDBFactory } from "fake-indexeddb";
import { indexedDbHistory } from "../history/indexeddb";
import { entryId, jobEntry, type HistoryEntry, type HistoryStore } from "../history/store";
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

const exampleDomain: Candidate = { kind: "domain", value: "example.com" };
const deepParams = { query: "example.com", type: "domain" };

export const savedDeepSearch = (target: Candidate = exampleDomain, data: unknown = deep): HistoryEntry => ({
  id: entryId(target, "breach_search", deepParams),
  target,
  title: "Deep breach search",
  params: deepParams,
  source: { type: "job", kind: "breach_search" },
  savedAt: 1,
  data,
});

export function openApp(path: string, historyStore: HistoryStore, answers: Record<string, unknown> = {}, allowed = ["dns_resolver", "breach", "database_search", "breach_search", "email_osint"]) {
  const requested: string[] = [];
  const fetchFn = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/v1/endpoints") return Response.json({ endpoints: allowed.map((name) => ({ name })) });
    requested.push(url);
    const answer = answers[url.replace(/^\/api/, "").split("?")[0]!];
    return answer ? Response.json(answer) : Response.json({ error: "not_found", message: "Nothing found for this target." }, { status: 404 });
  };
  render(
    <TestProviders fetchFn={fetchFn} path={path} historyStore={historyStore}>
      <AppRoutes />
    </TestProviders>,
  );
  return { requested };
}
