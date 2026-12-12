/**
 * Missile simulation state and outputs. Spec: docs/specs/flight-model.md §2.2, §4
 */
import type { Quaternion, Vector3 } from 'three';

export type MissilePhase = 'onLauncher' | 'boost' | 'flight' | 'falling' | 'crashed';

export type CrashCause = 'ground' | 'water' | 'outOfBounds';

export interface CrashInfo {
  readonly cause: CrashCause;
  /** Contact point (missile centre) in world space. */
  readonly position: Vector3;
  /** Velocity just before impact. */
  readonly velocity: Vector3;
  readonly speedMps: number;
  readonly timeS: number;
}

/** Body rates in rad/s. pitch > 0 nose up, yaw > 0 nose right, roll > 0 right wing down. */
export interface BodyRates {
  pitch: number;
  yaw: number;
  roll: number;
}

/**
 * Mutable plain-data state, advanced in place by `stepMissile`.
 * Render must treat it as read-only (use `toKinematicSnapshot`).
 */
export interface MissileState {
  phase: MissilePhase;
  readonly position: Vector3;
  readonly velocity: Vector3;
  /** Flight-frame orientation (forward +Z), without cosmetic bank. */
  readonly orientation: Quaternion;
  readonly prevPosition: Vector3;
  /** Previous tick's orientation including cosmetic bank (render interpolation). */
  readonly prevOrientation: Quaternion;
  readonly bodyRates: BodyRates;
  throttle: number;
  fuelKg: number;
  /** Cosmetic bank-to-turn angle (rad), applied only in the snapshot. */
  bankRad: number;
  boostTimeLeftS: number;
  gLoad: number;
  crash: CrashInfo | null;
  timeS: number;
  tick: number;
}

export interface MissileHud {
  readonly phase: MissilePhase;
  readonly speedMps: number;
  /** Height above the surface below (max of terrain and sea level). */
  readonly altitudeM: number;
  readonly fuelFraction: number;
  readonly throttle: number;
  readonly gLoad: number;
}
