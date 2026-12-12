/** Player settings shape, defaults and limits. Spec: docs/specs/settings.md */

import { QUALITY_TIERS, type GraphicsOverrides, type QualityTier } from './graphics';

export const GRAPHICS_QUALITIES: readonly QualityTier[] = QUALITY_TIERS;
export type GraphicsQuality = QualityTier;

export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export interface Settings {
  readonly graphicsQuality: GraphicsQuality;
  /** Per-option changes on top of the preset; cleared when a preset is picked. */
  readonly graphicsOverrides: GraphicsOverrides;
  readonly invertY: boolean;
  /** Steering multiplier (×). */
  readonly sensitivity: number;
  readonly units: UnitSystem;
  /** 0..1 */
  readonly masterVolume: number;
  readonly showFps: boolean;
}

export interface NumberLimits {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export const SENSITIVITY_LIMITS: NumberLimits = Object.freeze({ min: 0.25, max: 3, step: 0.05 });
export const MASTER_VOLUME_LIMITS: NumberLimits = Object.freeze({ min: 0, max: 1, step: 0.05 });

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  graphicsQuality: 'medium',
  graphicsOverrides: {},
  invertY: false,
  sensitivity: 1,
  units: 'metric',
  masterVolume: 0.8,
  showFps: false,
});

/** Bump when the Settings shape changes and add a migration in src/game/settings/migrations.ts */
export const SETTINGS_SCHEMA_VERSION = 2;
export const SETTINGS_STORAGE_KEY = 'missile-launcher:settings';
export const SETTINGS_SAVE_DEBOUNCE_MS = 300;
