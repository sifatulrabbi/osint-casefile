import type { Candidate } from "../search/detect";
import { targetKey } from "../targets/runs";
import type { HistoryEntry, HistoryStore, TargetSummary } from "./store";

const RESULTS = "results";
const TARGETS = "targets";

type StoredEntry = HistoryEntry & { targetKey: string };
type StoredTarget = TargetSummary & { key: string };

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const committed = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

function open(factory: IDBFactory, name: string) {
  const request = factory.open(name, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore(RESULTS, { keyPath: "id" }).createIndex("targetKey", "targetKey");
    db.createObjectStore(TARGETS, { keyPath: "key" });
  };
  return done(request);
}

const summary = ({ key: _key, ...rest }: StoredTarget): TargetSummary => rest;
const entry = ({ targetKey: _key, ...rest }: StoredEntry): HistoryEntry => rest;

export function indexedDbHistory(factory: IDBFactory, name = "casefile"): HistoryStore {
  let db: Promise<IDBDatabase> | null = null;
  const database = () => (db ??= open(factory, name));

  async function deleteResults(tx: IDBTransaction, key: string) {
    const keys = await done(tx.objectStore(RESULTS).index("targetKey").getAllKeys(key));
    for (const id of keys) tx.objectStore(RESULTS).delete(id);
  }

  return {
    async save(saved) {
      const tx = (await database()).transaction([RESULTS, TARGETS], "readwrite");
      const finished = committed(tx);
      const key = targetKey(saved.target);
      const existed = (await done(tx.objectStore(RESULTS).getKey(saved.id))) !== undefined;
      tx.objectStore(RESULTS).put({ ...saved, targetKey: key } satisfies StoredEntry);
      const previous = (await done(tx.objectStore(TARGETS).get(key))) as StoredTarget | undefined;
      tx.objectStore(TARGETS).put({
        key,
        target: saved.target,
        results: (previous?.results ?? 0) + (existed ? 0 : 1),
        lastSavedAt: Math.max(previous?.lastSavedAt ?? 0, saved.savedAt),
      } satisfies StoredTarget);
      await finished;
    },
    async forTarget(target: Candidate) {
      const tx = (await database()).transaction(RESULTS, "readonly");
      const stored = (await done(tx.objectStore(RESULTS).index("targetKey").getAll(targetKey(target)))) as StoredEntry[];
      return stored.map(entry).sort((a, b) => a.savedAt - b.savedAt);
    },
    async targets() {
      const tx = (await database()).transaction(TARGETS, "readonly");
      const stored = (await done(tx.objectStore(TARGETS).getAll())) as StoredTarget[];
      return stored.map(summary).sort((a, b) => b.lastSavedAt - a.lastSavedAt);
    },
    async removeTarget(target) {
      const tx = (await database()).transaction([RESULTS, TARGETS], "readwrite");
      const finished = committed(tx);
      const key = targetKey(target);
      await deleteResults(tx, key);
      tx.objectStore(TARGETS).delete(key);
      await finished;
    },
    async clear() {
      const tx = (await database()).transaction([RESULTS, TARGETS], "readwrite");
      const finished = committed(tx);
      tx.objectStore(RESULTS).clear();
      tx.objectStore(TARGETS).clear();
      await finished;
    },
  };
}
