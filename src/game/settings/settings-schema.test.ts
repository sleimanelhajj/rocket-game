import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MASTER_VOLUME_LIMITS,
  SENSITIVITY_LIMITS,
  SETTINGS_SCHEMA_VERSION,
} from '@/config/settings-defaults';
import { migrateSettings, sanitizeSettings, serializeSettings } from './settings-schema';

describe('sanitizeSettings', () => {
  it('returns defaults for non-objects', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('junk')).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings([1, 2])).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values and drops unknown keys', () => {
    const out = sanitizeSettings({ graphicsQuality: 'high', invertY: true, extra: 5 });
    expect(out.graphicsQuality).toBe('high');
    expect(out.invertY).toBe(true);
    expect(out).not.toHaveProperty('extra');
  });

  it('clamps numbers and replaces NaN / wrong types with defaults', () => {
    expect(sanitizeSettings({ sensitivity: 99 }).sensitivity).toBe(SENSITIVITY_LIMITS.max);
    expect(sanitizeSettings({ masterVolume: -1 }).masterVolume).toBe(MASTER_VOLUME_LIMITS.min);
    expect(sanitizeSettings({ sensitivity: Number.NaN }).sensitivity).toBe(DEFAULT_SETTINGS.sensitivity);
    expect(sanitizeSettings({ sensitivity: '2' }).sensitivity).toBe(DEFAULT_SETTINGS.sensitivity);
  });

  it('replaces invalid enums and booleans with defaults', () => {
    const out = sanitizeSettings({ graphicsQuality: 'extreme', units: 'cubits', showFps: 'yes' });
    expect(out.graphicsQuality).toBe(DEFAULT_SETTINGS.graphicsQuality);
    expect(out.units).toBe(DEFAULT_SETTINGS.units);
    expect(out.showFps).toBe(DEFAULT_SETTINGS.showFps);
  });
});

describe('migrateSettings', () => {
  it('returns defaults for undefined (nothing saved)', () => {
    expect(migrateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips a serialized envelope', () => {
    const s = { ...DEFAULT_SETTINGS, units: 'imperial' as const, sensitivity: 1.5 };
    const env = serializeSettings(s);
    expect(env.version).toBe(SETTINGS_SCHEMA_VERSION);
    expect(migrateSettings(env)).toEqual(s);
  });

  it('treats a raw unversioned object as version 0 and migrates it', () => {
    const out = migrateSettings({ graphicsQuality: 'low', invertY: true });
    expect(out.graphicsQuality).toBe('low');
    expect(out.invertY).toBe(true);
  });

  it('sanitizes data from a newer unknown version', () => {
    const out = migrateSettings({ version: SETTINGS_SCHEMA_VERSION + 5, data: { showFps: true, future: 1 } });
    expect(out.showFps).toBe(true);
    expect(out).not.toHaveProperty('future');
  });

  it('falls back to defaults for corrupt envelopes', () => {
    expect(migrateSettings({ version: 1, data: 'nope' })).toEqual(DEFAULT_SETTINGS);
  });
});

describe('graphics overrides in settings (schema v2)', () => {
  it('migrates v1 data to v2 with empty overrides', () => {
    const s = migrateSettings({ version: 1, data: { graphicsQuality: 'high', invertY: true } });
    expect(s.graphicsQuality).toBe('high');
    expect(s.graphicsOverrides).toEqual({});
    expect(s.invertY).toBe(true);
  });
  it('keeps valid overrides and accepts the ultra preset', () => {
    const s = sanitizeSettings({ graphicsQuality: 'ultra', graphicsOverrides: { clouds: false, fog: 7 } });
    expect(s.graphicsQuality).toBe('ultra');
    expect(s.graphicsOverrides).toEqual({ clouds: false });
  });
});
