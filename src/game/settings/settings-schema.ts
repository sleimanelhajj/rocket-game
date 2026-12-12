/** Settings validation, versioned envelope and migrations. Spec: docs/specs/settings.md */
import {
  DEFAULT_SETTINGS,
  GRAPHICS_QUALITIES,
  MASTER_VOLUME_LIMITS,
  SENSITIVITY_LIMITS,
  SETTINGS_SCHEMA_VERSION,
  UNIT_SYSTEMS,
  type NumberLimits,
  type Settings,
} from '@/config/settings-defaults';
import { sanitizeGraphicsOverrides } from '@/config/graphics';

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
];

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function pickNumber(value: unknown, limits: NumberLimits, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(limits.max, Math.max(limits.min, value));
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
    sensitivity: pickNumber(r.sensitivity, SENSITIVITY_LIMITS, d.sensitivity),
    units: pickEnum(r.units, UNIT_SYSTEMS, d.units),
    masterVolume: pickNumber(r.masterVolume, MASTER_VOLUME_LIMITS, d.masterVolume),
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
