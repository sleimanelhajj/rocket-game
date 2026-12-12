/**
 * Input tuning. Mirrors docs/specs/controls.md §3 — change the spec first.
 */

/** Rectangle in normalized viewport coordinates (0..1, y measured from the top). */
export interface NormalizedRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface KeyBindings {
  readonly pitchUp: readonly string[];
  readonly pitchDown: readonly string[];
  readonly yawLeft: readonly string[];
  readonly yawRight: readonly string[];
  readonly rollLeft: readonly string[];
  readonly rollRight: readonly string[];
  readonly throttleUp: readonly string[];
  readonly throttleDown: readonly string[];
  readonly launch: readonly string[];
  readonly boost: readonly string[];
}

export interface ControlSettings {
  /** false: up = nose up (default). true: flight-sim convention (push forward = nose down). */
  readonly invertY: boolean;
  /** Multiplier on pitch/yaw/roll, 0.25..2. */
  readonly sensitivity: number;
}

export interface ControlsConfig {
  readonly initialThrottle: number;
  readonly throttleRatePerS: number;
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
    readonly buttons: {
      readonly throttleUp: number;
      readonly throttleDown: number;
      readonly launch: number;
      readonly boost: number;
    };
  };
  readonly touch: {
    readonly stickRadiusPx: number;
    readonly stickDeadZone: number;
    readonly expo: number;
    readonly zones: { readonly stick: NormalizedRect; readonly throttle: NormalizedRect; readonly launch: NormalizedRect };
  };
  readonly mouse: { readonly enabled: boolean; readonly sensitivity: number; readonly recenterPerS: number };
  readonly gyro: { readonly enabled: boolean; readonly maxTiltDeg: number; readonly deadZone: number };
}

export const CONTROLS_CONFIG: ControlsConfig = {
  initialThrottle: 1,
  throttleRatePerS: 0.5,
  sensitivityRange: { min: 0.25, max: 2 },
  defaultSettings: { invertY: false, sensitivity: 1 },
  keyboard: {
    pitchUp: ['KeyW', 'ArrowUp'],
    pitchDown: ['KeyS', 'ArrowDown'],
    yawLeft: ['KeyA', 'ArrowLeft'],
    yawRight: ['KeyD', 'ArrowRight'],
    rollLeft: ['KeyQ'],
    rollRight: ['KeyE'],
    throttleUp: ['KeyR', 'ShiftLeft', 'ShiftRight'],
    throttleDown: ['KeyF'],
    launch: ['Space'],
    boost: ['KeyB'],
  },
  gamepad: {
    stickDeadZone: 0.15,
    triggerDeadZone: 0.05,
    expo: 0.3,
    axes: { yaw: 0, pitch: 1, roll: 2 },
    buttons: { throttleUp: 7, throttleDown: 6, launch: 0, boost: 5 },
  },
  touch: {
    stickRadiusPx: 60,
    stickDeadZone: 0.1,
    expo: 0.2,
    zones: {
      stick: { x0: 0, y0: 0.25, x1: 0.5, y1: 1 },
      throttle: { x0: 0.85, y0: 0.15, x1: 1, y1: 0.65 },
      launch: { x0: 0.62, y0: 0.7, x1: 0.84, y1: 1 },
    },
  },
  mouse: { enabled: false, sensitivity: 0.004, recenterPerS: 2 },
  gyro: { enabled: false, maxTiltDeg: 25, deadZone: 0.08 },
};
