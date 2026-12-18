/** Player settings shape, defaults and limits. Spec: docs/specs/settings.md */

import { QUALITY_TIERS, type GraphicsOverrides, type QualityTier } from './graphics';
import { DEFAULT_GAMEPAD, DEFAULT_KEYBOARD, type GamepadMap, type KeyboardMap } from './bindings';

export const GRAPHICS_QUALITIES: readonly QualityTier[] = QUALITY_TIERS;
export type GraphicsQuality = QualityTier;

export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];
export const THROTTLE_MODES = ['hold', 'steps'] as const;
export type ThrottleMode = (typeof THROTTLE_MODES)[number];

export const STEERING_MODES = ['mouse', 'wasd'] as const;
export type SteeringMode = (typeof STEERING_MODES)[number];

export interface Settings {
  readonly steering: SteeringMode;
  readonly graphicsQuality: GraphicsQuality;
  /** Per-option changes on top of the preset; cleared when a preset is picked. */
  readonly graphicsOverrides: GraphicsOverrides;
  readonly invertY: boolean;
  /** Steering multiplier (×). */
  readonly pitchSensitivity: number;
  readonly yawSensitivity: number;
  readonly rollSensitivity: number;
  readonly mouseEnabled: boolean;
  readonly mouseWheelRoll: boolean;
  readonly mouseSensitivity: number;
  readonly gyroEnabled: boolean;
  readonly throttleMode: ThrottleMode;
  readonly keyboard: KeyboardMap;
  readonly gamepad: GamepadMap;
  readonly units: UnitSystem;
  /** 0..1 */
  readonly masterVolume: number;
  readonly effectsVolume: number;
  readonly ambienceVolume: number;
  readonly reducedMotion: boolean;
  readonly showFps: boolean;
}

export interface NumberLimits {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export const SENSITIVITY_LIMITS: NumberLimits = Object.freeze({ min: 0.25, max: 3, step: 0.05 });
export const MOUSE_SENSITIVITY_LIMITS: NumberLimits = Object.freeze({ min: 0.001, max: 0.02, step: 0.001 });
export const MASTER_VOLUME_LIMITS: NumberLimits = Object.freeze({ min: 0, max: 1, step: 0.05 });

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  graphicsQuality: 'medium',
  graphicsOverrides: {},
  invertY: false,
  pitchSensitivity: 1,
  yawSensitivity: 1,
  rollSensitivity: 1,
  steering: 'mouse',
  mouseEnabled: true,
  mouseWheelRoll: false,
  mouseSensitivity: 0.004,
  gyroEnabled: false,
  throttleMode: 'hold',
  keyboard: DEFAULT_KEYBOARD,
  gamepad: DEFAULT_GAMEPAD,
  units: 'metric',
  masterVolume: 0.8,
  effectsVolume: 1,
  ambienceVolume: 0.65,
  reducedMotion: false,
  showFps: false,
});

/** Bump when the Settings shape changes and add a migration in src/game/settings/settings-schema.ts */
export const SETTINGS_SCHEMA_VERSION = 6;
export const SETTINGS_STORAGE_KEY = 'missile-launcher:settings';
export const SETTINGS_SAVE_DEBOUNCE_MS = 300;
