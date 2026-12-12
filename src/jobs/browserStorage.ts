import type { JobStorage } from "./store";

export function browserStorage(key: string): JobStorage {
  return {
    load() {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    save(value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        return;
      }
    },
  };
}
