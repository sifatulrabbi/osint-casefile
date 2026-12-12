import { createContext, useContext, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { HistoryEntry, HistoryStore } from "../history/store";

export type History = { store: HistoryStore; record(entry: HistoryEntry): Promise<void> };

export const HISTORY_KEY = ["history"] as const;

export function createHistory(store: HistoryStore, queryClient: QueryClient): History {
  return {
    store,
    async record(entry) {
      await store.save(entry);
      await queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
    },
  };
}

const HistoryContext = createContext<History | null>(null);

export function HistoryProvider({ history, children }: { history: History; children: ReactNode }) {
  return <HistoryContext.Provider value={history}>{children}</HistoryContext.Provider>;
}

export function useHistory(): History {
  const history = useContext(HistoryContext);
  if (!history) throw new Error("useHistory needs a HistoryProvider");
  return history;
}
