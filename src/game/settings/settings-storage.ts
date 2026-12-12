/** Storage adapters for settings persistence. Spec: docs/specs/settings.md */
import { get, set } from 'idb-keyval';

export interface SettingsStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

/** IndexedDB-backed storage (idb-keyval default store). */
export function createIdbSettingsStorage(): SettingsStorage {
  return {
    get: (key) => get(key),
    set: (key, value) => set(key, value),
  };
}

/** In-memory storage for tests and environments without IndexedDB. */
export function createMemorySettingsStorage(initial: Record<string, unknown> = {}): SettingsStorage {
  const map = new Map<string, unknown>(Object.entries(initial));
  return {
    get: (key) => Promise.resolve(map.get(key)),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
  };
}
