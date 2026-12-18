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
    expect(sanitizeSettings({ pitchSensitivity: 99 }).pitchSensitivity).toBe(SENSITIVITY_LIMITS.max);
    expect(sanitizeSettings({ masterVolume: -1 }).masterVolume).toBe(MASTER_VOLUME_LIMITS.min);
    expect(sanitizeSettings({ pitchSensitivity: Number.NaN }).pitchSensitivity).toBe(
      DEFAULT_SETTINGS.pitchSensitivity,
    );
    expect(sanitizeSettings({ pitchSensitivity: '2' }).pitchSensitivity).toBe(
      DEFAULT_SETTINGS.pitchSensitivity,
    );
  });

  it('replaces invalid enums and booleans with defaults', () => {
    const out = sanitizeSettings({ graphicsQuality: 'extreme', units: 'cubits', showFps: 'yes' });
    expect(out.graphicsQuality).toBe(DEFAULT_SETTINGS.graphicsQuality);
    expect(out.units).toBe(DEFAULT_SETTINGS.units);
    expect(out.showFps).toBe(DEFAULT_SETTINGS.showFps);
  });
});

describe('migrateSettings', () => {
  it('remembers WASD but defaults old and invalid preferences to mouse', () => {
    expect(migrateSettings(serializeSettings({ ...DEFAULT_SETTINGS, steering: 'wasd' })).steering).toBe(
      'wasd',
    );
    expect(migrateSettings({ version: 5, data: { mouseEnabled: false } }).steering).toBe('mouse');
    expect(sanitizeSettings({ steering: 'other' }).steering).toBe('mouse');
  });
  it('returns defaults for undefined (nothing saved)', () => {
    expect(migrateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips a serialized envelope', () => {
    const s = { ...DEFAULT_SETTINGS, units: 'imperial' as const, pitchSensitivity: 1.5 };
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

describe('v3 controls', () => {
  it('preserves v2 preferences and copies sensitivity to all three axes', () => {
    const prefs = {
      graphicsQuality: 'high',
      graphicsOverrides: { clouds: false },
      invertY: true,
      units: 'imperial',
      masterVolume: 0.3,
      showFps: true,
    };
    const out = migrateSettings({ version: 2, data: { ...prefs, sensitivity: 1.8 } });
    expect(out).toEqual({
      ...DEFAULT_SETTINGS,
      ...prefs,
      pitchSensitivity: 1.8,
      yawSensitivity: 1.8,
      rollSensitivity: 1.8,
    });
    expect(out).not.toHaveProperty('sensitivity');
    expect(migrateSettings({ sensitivity: 5 }).yawSensitivity).toBe(3);
  });
  it('round trips custom maps and optional controls after migration', () => {
    const data = {
      ...DEFAULT_SETTINGS,
      mouseEnabled: true,
      gyroEnabled: true,
      mouseSensitivity: 0.013,
      throttleMode: 'steps' as const,
      keyboard: { ...DEFAULT_SETTINGS.keyboard, launch: 'KeyB' },
      gamepad: { ...DEFAULT_SETTINGS.gamepad, pause: 5 },
    };
    const envelope = serializeSettings(data);
    expect(envelope.version).toBe(SETTINGS_SCHEMA_VERSION);
    expect(migrateSettings(envelope)).toEqual(data);
  });
  it('clamps axis and mouse limits and discards corrupt preferences', () => {
    expect(
      sanitizeSettings({
        yawSensitivity: Infinity,
        rollSensitivity: -1,
        mouseSensitivity: 5,
        gyroEnabled: 1,
        mouseEnabled: 'yes',
        throttleMode: 'bad',
      }),
    ).toEqual({ ...DEFAULT_SETTINGS, rollSensitivity: 0.25, mouseSensitivity: 0.02 });
  });
  it('reserves every valid assignment before deterministic repairs, dropping unknown keys', () => {
    const raw = {
      keyboard: {
        pitchUp: 'ControlRight',
        pitchDown: 'KeyW',
        yawLeft: 'KeyW',
        boost: 'KeyB',
        rollLeft: 'Escape',
        pause: 'KeyA',
      },
      gamepad: { pitchDown: 12, rollRight: 12, pause: 17, boost: 5 },
    };
    const out = sanitizeSettings(raw);
    expect(out.keyboard).toEqual({
      ...DEFAULT_SETTINGS.keyboard,
      pitchUp: 'KeyS',
      pitchDown: 'KeyW',
      yawLeft: 'KeyP',
      pause: 'KeyA',
    });
    expect(out.gamepad).toEqual({ ...DEFAULT_SETTINGS.gamepad, pitchUp: 13, pitchDown: 12 });
    expect(sanitizeSettings(out)).toEqual(out);
    expect(sanitizeSettings({ keyboard: [], gamepad: '12' })).toEqual(DEFAULT_SETTINGS);
  });
});

it('upgrades v3 mute and controls without losing them and persists independent channel settings', () => {
  const saved = { masterVolume: 0, keyboard: { ...DEFAULT_SETTINGS.keyboard, launch: 'KeyB' } };
  const migrated = migrateSettings({ version: 3, data: saved });
  expect(migrated).toMatchObject({ ...saved, effectsVolume: 1, ambienceVolume: 0.65, reducedMotion: false });
  const next = { ...migrated, effectsVolume: 0.3, ambienceVolume: 0, reducedMotion: true };
  expect(serializeSettings(next).version).toBe(SETTINGS_SCHEMA_VERSION);
  expect(migrateSettings(serializeSettings(next))).toEqual(next);
  expect(sanitizeSettings({ effectsVolume: 2, ambienceVolume: -1, reducedMotion: 1 })).toMatchObject({
    effectsVolume: 1,
    ambienceVolume: 0,
    reducedMotion: false,
  });
});

it('preserves prior settings and saves an explicit wheel opt-in', () => {
  const previous = migrateSettings({ version: 4, data: { invertY: true } });
  expect(previous).toMatchObject({ invertY: true, mouseWheelRoll: false });
  const enabled = { ...previous, mouseWheelRoll: true };
  expect(migrateSettings(serializeSettings(enabled))).toEqual(enabled);
});
