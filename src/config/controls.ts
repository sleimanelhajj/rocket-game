/**
 * Input tuning. Mirrors docs/specs/controls.md §§3, 9 — change the spec first.
 */
import { DEFAULT_GAMEPAD, DEFAULT_KEYBOARD, keyboardCodes, type GamepadMap } from './bindings';
import { DEFAULT_SETTINGS, SENSITIVITY_LIMITS, type Settings } from './settings-defaults';

/** Rectangle in normalized viewport coordinates (0..1, y measured from the top). */
export interface NormalizedRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export type KeyBindings = ReturnType<typeof keyboardCodes>;

export const WASD_STEERING: KeyBindings = {
  pitchUp: ['KeyW'],
  pitchDown: ['KeyS'],
  yawLeft: ['KeyA'],
  yawRight: ['KeyD'],
  rollLeft: [],
  rollRight: [],
  throttleUp: [],
  throttleDown: [],
  pause: [],
  launch: [],
};

export type ControlSettings = Pick<
  Settings,
  'invertY' | 'pitchSensitivity' | 'yawSensitivity' | 'rollSensitivity' | 'throttleMode'
>;

export interface ControlsConfig {
  readonly initialThrottle: number;
  readonly throttleRatePerS: number;
  readonly throttleStep: number;
  readonly sensitivityRange: { readonly min: number; readonly max: number };
  readonly defaultSettings: ControlSettings;
  /** KeyboardEvent.code values. Ctrl deliberately unbound (Ctrl+W closes the tab). */
  readonly keyboard: KeyBindings;
  readonly gamepad: {
    readonly stickDeadZone: number;
    readonly triggerDeadZone: number;
    readonly expo: number;
    /** Standard-mapping indices. */
    readonly axes: { readonly yaw: number; readonly pitch: number; readonly roll: number };
    readonly buttons: GamepadMap;
  };
  readonly touch: {
    readonly stickRadiusPx: number;
    readonly stickDeadZone: number;
    readonly expo: number;
    readonly zones: {
      readonly stick: NormalizedRect;
      readonly throttle: NormalizedRect;
    };
  };
  readonly mouse: {
    readonly sensitivity: number;
    readonly radiusFraction: number;
    readonly deadZone: number;
    readonly expo: number;
    readonly responsePerS: number;
  };
  readonly gyro: { readonly enabled: boolean; readonly maxTiltDeg: number; readonly deadZone: number };
}

export const CONTROLS_CONFIG: ControlsConfig = {
  initialThrottle: 1,
  throttleRatePerS: 0.5,
  throttleStep: 0.1,
  sensitivityRange: SENSITIVITY_LIMITS,
  defaultSettings: {
    invertY: DEFAULT_SETTINGS.invertY,
    pitchSensitivity: DEFAULT_SETTINGS.pitchSensitivity,
    yawSensitivity: DEFAULT_SETTINGS.yawSensitivity,
    rollSensitivity: DEFAULT_SETTINGS.rollSensitivity,
    throttleMode: DEFAULT_SETTINGS.throttleMode,
  },
  keyboard: keyboardCodes(DEFAULT_KEYBOARD),
  gamepad: {
    stickDeadZone: 0.15,
    triggerDeadZone: 0.05,
    expo: 0.3,
    axes: { yaw: 0, pitch: 1, roll: 2 },
    buttons: DEFAULT_GAMEPAD,
  },
  touch: {
    stickRadiusPx: 60,
    stickDeadZone: 0.1,
    expo: 0.2,
    zones: {
      stick: { x0: 0, y0: 0.25, x1: 0.5, y1: 1 },
      throttle: { x0: 0.85, y0: 0.15, x1: 1, y1: 0.65 },
    },
  },
  mouse: {
    sensitivity: DEFAULT_SETTINGS.mouseSensitivity,
    radiusFraction: 0.21,
    deadZone: 0.08,
    expo: 0.12,
    responsePerS: 32,
  },
  gyro: { enabled: false, maxTiltDeg: 25, deadZone: 0.08 },
};
