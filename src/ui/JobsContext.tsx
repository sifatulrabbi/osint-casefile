import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { JobStore } from "../jobs/store";

const JobStoreContext = createContext<JobStore | null>(null);

export function JobStoreProvider({ store, children }: { store: JobStore; children: ReactNode }) {
  return <JobStoreContext.Provider value={store}>{children}</JobStoreContext.Provider>;
}

export function useJobStore(): JobStore {
  const store = useContext(JobStoreContext);
  if (!store) throw new Error("useJobStore needs a JobStoreProvider");
  return store;
}

export function useJobs() {
  const store = useJobStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
