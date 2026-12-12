/** Settings signal store with debounced persistence. Spec: docs/specs/settings.md */
import { signal, type ReadonlySignal } from '@preact/signals';
import {
  DEFAULT_SETTINGS,
  SETTINGS_SAVE_DEBOUNCE_MS,
  SETTINGS_STORAGE_KEY,
  type Settings,
} from '@/config/settings-defaults';
import { migrateSettings, sanitizeSettings, serializeSettings } from './settings-schema';
import type { SettingsStorage } from './settings-storage';

export interface SettingsStoreOptions {
  readonly debounceMs?: number;
  readonly storageKey?: string;
  /** Called when storage fails; defaults to console.warn. */
  readonly onError?: (error: unknown) => void;
  /** First-run and reset values (e.g. a device-suggested graphics tier); default DEFAULT_SETTINGS. */
  readonly defaults?: Settings;
}

export interface SettingsStore {
  readonly settings: ReadonlySignal<Settings>;
  update(patch: Partial<Settings>): void;
  reset(): void;
  load(): Promise<void>;
  /** Saves immediately if a debounced save is pending. */
  flush(): Promise<void>;
  dispose(): void;
}

export function createSettingsStore(storage: SettingsStorage, options: SettingsStoreOptions = {}): SettingsStore {
  const debounceMs = options.debounceMs ?? SETTINGS_SAVE_DEBOUNCE_MS;
  const key = options.storageKey ?? SETTINGS_STORAGE_KEY;
  const onError = options.onError ?? ((e: unknown) => console.warn('[settings] storage error', e));
  const defaults = options.defaults ?? DEFAULT_SETTINGS;
  const settings = signal<Settings>({ ...defaults });
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = async (): Promise<void> => {
    try {
      await storage.set(key, serializeSettings(settings.value));
    } catch (e) {
      onError(e);
    }
  };

  const cancelPending = (): boolean => {
    if (timer === undefined) return false;
    clearTimeout(timer);
    timer = undefined;
    return true;
  };

  const scheduleSave = (): void => {
    cancelPending();
    timer = setTimeout(() => {
      timer = undefined;
      void save();
    }, debounceMs);
  };

  return {
    settings,
    update(patch) {
      settings.value = sanitizeSettings({ ...settings.value, ...patch });
      scheduleSave();
    },
    reset() {
      settings.value = { ...defaults };
      scheduleSave();
    },
    async load() {
      try {
        const raw = await storage.get(key);
        settings.value = raw === undefined || raw === null ? { ...defaults } : migrateSettings(raw);
      } catch (e) {
        onError(e);
        settings.value = { ...defaults };
      }
    },
    async flush() {
      if (cancelPending()) await save();
    },
    dispose() {
      cancelPending();
    },
  };
}
