import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_SAVE_DEBOUNCE_MS,
  SETTINGS_SCHEMA_VERSION,
  SETTINGS_STORAGE_KEY,
} from '@/config/settings-defaults';
import { createMemorySettingsStorage, type SettingsStorage } from './settings-storage';
import { createSettingsStore } from './settings-store';

afterEach(() => {
  vi.useRealTimers();
});

describe('createSettingsStore', () => {
  it('starts with defaults and loads defaults from empty storage', async () => {
    const store = createSettingsStore(createMemorySettingsStorage());
    expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
    await store.load();
    expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
  });

  it('uses device-specific first-run defaults when nothing is saved (and for reset)', async () => {
    const defaults = { ...DEFAULT_SETTINGS, graphicsQuality: 'high' as const };
    const store = createSettingsStore(createMemorySettingsStorage(), { defaults });
    await store.load();
    expect(store.settings.value.graphicsQuality).toBe('high');
    store.update({ graphicsQuality: 'low' });
    store.reset();
    expect(store.settings.value.graphicsQuality).toBe('high');
    store.dispose();
  });

  it('a saved choice wins over first-run defaults', async () => {
    const storage = createMemorySettingsStorage();
    const first = createSettingsStore(storage);
    first.update({ graphicsQuality: 'low' });
    await first.flush();
    const store = createSettingsStore(storage, {
      defaults: { ...DEFAULT_SETTINGS, graphicsQuality: 'ultra' },
    });
    await store.load();
    expect(store.settings.value.graphicsQuality).toBe('low');
  });

  it('update replaces the settings object immutably and sanitizes', () => {
    const store = createSettingsStore(createMemorySettingsStorage());
    const before = store.settings.value;
    store.update({ pitchSensitivity: 100, invertY: true });
    expect(store.settings.value).not.toBe(before);
    expect(store.settings.value.invertY).toBe(true);
    expect(store.settings.value.pitchSensitivity).toBeLessThanOrEqual(3);
  });

  it('persists a versioned envelope on flush and reloads in a new store', async () => {
    const storage = createMemorySettingsStorage();
    const a = createSettingsStore(storage);
    a.update({ units: 'imperial', showFps: true });
    await a.flush();
    expect(await storage.get(SETTINGS_STORAGE_KEY)).toEqual({
      version: SETTINGS_SCHEMA_VERSION,
      data: { ...DEFAULT_SETTINGS, units: 'imperial', showFps: true },
    });
    const b = createSettingsStore(storage);
    await b.load();
    expect(b.settings.value.units).toBe('imperial');
    expect(b.settings.value.showFps).toBe(true);
  });

  it('debounces saves', async () => {
    vi.useFakeTimers();
    const storage = createMemorySettingsStorage();
    const setSpy = vi.spyOn(storage, 'set');
    const store = createSettingsStore(storage);
    store.update({ masterVolume: 0.1 });
    store.update({ masterVolume: 0.2 });
    store.update({ masterVolume: 0.3 });
    expect(setSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SETTINGS_SAVE_DEBOUNCE_MS);
    expect(setSpy).toHaveBeenCalledTimes(1);
  });

  it('reset restores defaults', () => {
    const store = createSettingsStore(createMemorySettingsStorage());
    store.update({ graphicsQuality: 'high' });
    store.reset();
    expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
  });

  it('survives storage failures', async () => {
    const broken: SettingsStorage = {
      get: () => Promise.reject(new Error('blocked')),
      set: () => Promise.reject(new Error('quota')),
    };
    const store = createSettingsStore(broken, { onError: () => undefined });
    await expect(store.load()).resolves.toBeUndefined();
    expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
    store.update({ invertY: true });
    await expect(store.flush()).resolves.toBeUndefined();
  });

  it('migrates legacy unversioned data on load', async () => {
    const storage = createMemorySettingsStorage({ [SETTINGS_STORAGE_KEY]: { graphicsQuality: 'low' } });
    const store = createSettingsStore(storage);
    await store.load();
    expect(store.settings.value.graphicsQuality).toBe('low');
  });
});
