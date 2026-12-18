/** Settings validation, versioned envelope and migrations. Spec: docs/specs/settings.md */
import {
  DEFAULT_SETTINGS,
  GRAPHICS_QUALITIES,
  MASTER_VOLUME_LIMITS,
  MOUSE_SENSITIVITY_LIMITS,
  SENSITIVITY_LIMITS,
  SETTINGS_SCHEMA_VERSION,
  STEERING_MODES,
  THROTTLE_MODES,
  UNIT_SYSTEMS,
  type NumberLimits,
  type Settings,
} from '@/config/settings-defaults';
import { sanitizeGraphicsOverrides } from '@/config/graphics';
import { ACTIONS, isBindableButton, isBindableCode, type Action } from '@/config/bindings';

export interface SettingsEnvelope {
  readonly version: number;
  readonly data: Settings;
}

type RawRecord = Record<string, unknown>;

/** MIGRATIONS[n] upgrades raw data from schema version n to n + 1. */
export const MIGRATIONS: ReadonlyArray<(data: RawRecord) => RawRecord> = [
  // v0 → v1: pre-versioning raw object. Same field names; sanitize handles the rest.
  (data) => ({ ...data }),
  // v1 → v2: graphics overrides added (Ultra preset + per-option settings).
  (data) => ({ ...data, graphicsOverrides: {} }),
  // v2 → v3: inherit the single steering multiplier. Missing fields get defaults during validation.
  ({ sensitivity, ...data }) => ({
    pitchSensitivity: sensitivity,
    yawSensitivity: sensitivity,
    rollSensitivity: sensitivity,
    ...data,
  }),
  // v3 → v4: old saves retain their master gain. Channel levels are independent.
  (data) => ({
    effectsVolume: DEFAULT_SETTINGS.effectsVolume,
    ambienceVolume: DEFAULT_SETTINGS.ambienceVolume,
    reducedMotion: DEFAULT_SETTINGS.reducedMotion,
    ...data,
  }),
  // v4 → v5: wheel roll is opt-in.
  (data) => ({ mouseWheelRoll: false, ...data }),
  // v5 → v6: legacy mouseEnabled never selected a steering scheme.
  (data) => ({ ...data, steering: DEFAULT_SETTINGS.steering }),
];

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function pickNumber(value: unknown, limits: NumberLimits, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(limits.max, Math.max(limits.min, value));
}

/** Reserve valid primaries, then each missing action's own default, then any remaining free defaults. */
function sanitizeBindings<T extends string | number>(
  raw: unknown,
  defaults: Readonly<Record<Action, T>>,
  valid: (value: unknown) => value is T,
): Readonly<Record<Action, T>> {
  if (!isRecord(raw)) return defaults;
  const result = { ...defaults };
  const used = new Set<T>();
  const missing: Action[] = [];
  for (const action of ACTIONS) {
    const value = raw[action];
    if (valid(value) && !used.has(value)) {
      result[action] = value;
      used.add(value);
    } else missing.push(action);
  }
  const displaced: Action[] = [];
  for (const action of missing) {
    if (used.has(defaults[action])) displaced.push(action);
    else used.add(defaults[action]);
  }
  const free = ACTIONS.map((action) => defaults[action]).filter((value) => !used.has(value));
  // Ten unique defaults for ten actions guarantee a free slot for every displaced binding.
  for (const action of displaced) {
    const value = free.shift();
    if (value !== undefined) result[action] = value;
  }
  return result;
}

/** Coerces any unknown input into a valid Settings object (unknown keys dropped). */
export function sanitizeSettings(raw: unknown): Settings {
  const r = isRecord(raw) ? raw : {};
  const d = DEFAULT_SETTINGS;
  const graphicsQuality = pickEnum(r.graphicsQuality, GRAPHICS_QUALITIES, d.graphicsQuality);
  return {
    graphicsQuality,
    graphicsOverrides: sanitizeGraphicsOverrides(graphicsQuality, r.graphicsOverrides),
    invertY: pickBool(r.invertY, d.invertY),
    pitchSensitivity: pickNumber(r.pitchSensitivity, SENSITIVITY_LIMITS, d.pitchSensitivity),
    yawSensitivity: pickNumber(r.yawSensitivity, SENSITIVITY_LIMITS, d.yawSensitivity),
    rollSensitivity: pickNumber(r.rollSensitivity, SENSITIVITY_LIMITS, d.rollSensitivity),
    steering: pickEnum(r.steering, STEERING_MODES, d.steering),
    mouseEnabled: pickBool(r.mouseEnabled, d.mouseEnabled),
    mouseWheelRoll: pickBool(r.mouseWheelRoll, d.mouseWheelRoll),
    mouseSensitivity: pickNumber(r.mouseSensitivity, MOUSE_SENSITIVITY_LIMITS, d.mouseSensitivity),
    gyroEnabled: pickBool(r.gyroEnabled, d.gyroEnabled),
    throttleMode: pickEnum(r.throttleMode, THROTTLE_MODES, d.throttleMode),
    keyboard: sanitizeBindings(r.keyboard, d.keyboard, isBindableCode),
    gamepad: sanitizeBindings(r.gamepad, d.gamepad, isBindableButton),
    units: pickEnum(r.units, UNIT_SYSTEMS, d.units),
    masterVolume: pickNumber(r.masterVolume, MASTER_VOLUME_LIMITS, d.masterVolume),
    effectsVolume: pickNumber(r.effectsVolume, MASTER_VOLUME_LIMITS, d.effectsVolume),
    ambienceVolume: pickNumber(r.ambienceVolume, MASTER_VOLUME_LIMITS, d.ambienceVolume),
    reducedMotion: pickBool(r.reducedMotion, d.reducedMotion),
    showFps: pickBool(r.showFps, d.showFps),
  };
}

function readEnvelope(raw: unknown): { version: number; data: unknown } {
  if (isRecord(raw) && typeof raw.version === 'number' && 'data' in raw) {
    return { version: raw.version, data: raw.data };
  }
  return { version: 0, data: raw };
}

/** Upgrades stored data (envelope or legacy raw object) to the current Settings. */
export function migrateSettings(raw: unknown): Settings {
  if (raw === undefined || raw === null) return { ...DEFAULT_SETTINGS };
  const { version, data } = readEnvelope(raw);
  if (!isRecord(data)) return { ...DEFAULT_SETTINGS };
  let current: RawRecord = data;
  for (let v = Math.max(0, Math.floor(version)); v < SETTINGS_SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (step) current = step(current);
  }
  return sanitizeSettings(current);
}

export function serializeSettings(settings: Settings): SettingsEnvelope {
  return { version: SETTINGS_SCHEMA_VERSION, data: { ...settings } };
}
