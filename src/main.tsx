import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import "@fontsource-variable/public-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "./index.css";
import { createApiClient } from "./api/client";
import { realClock, throttleFetch } from "./api/throttle";
import { JOB_DEFINITIONS } from "./jobs/definitions";
import { browserStorage } from "./jobs/browserStorage";
import { createJobStore } from "./jobs/store";
import { indexedDbHistory } from "./history/indexeddb";
import { jobEntry } from "./history/store";
import { createHistory, HistoryProvider } from "./ui/HistoryContext";
import { ApiClientProvider } from "./ui/ApiClientContext";
import { createTargetRuns } from "./targets/runs";
import { JobStoreProvider } from "./ui/JobsContext";
import { TargetRunsProvider } from "./ui/TargetRunsContext";
import { App } from "./App";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

const history = createHistory(indexedDbHistory(indexedDB), queryClient);
const client = createApiClient(throttleFetch(fetch.bind(globalThis), { minIntervalMs: 1100, ...realClock }));
const jobStore = createJobStore({
  client,
  definitions: JOB_DEFINITIONS,
  ...realClock,
  storage: browserStorage("casefile.jobs"),
  onSpend: () => void queryClient.invalidateQueries({ queryKey: ["account"] }),
  onDone: (job) => {
    const entry = jobEntry(job, Date.now());
    if (entry) void history.record(entry);
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider client={client}>
        <HistoryProvider history={history}>
          <JobStoreProvider store={jobStore}>
            <TargetRunsProvider runs={createTargetRuns()}>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </TargetRunsProvider>
          </JobStoreProvider>
        </HistoryProvider>
      </ApiClientProvider>
    </QueryClientProvider>
  </StrictMode>,
);
