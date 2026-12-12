/**
 * Pure camera math (no Object3D). Spec: docs/specs/camera.md §2
 * Functions write into caller-provided `out` objects to stay allocation-free per frame.
 */
import { Vector3 } from 'three';
import { clamp, inverseLerp, lerp, type KinematicSnapshot, type Pose } from '@/core';
import type { CameraSmoothingConfig, ChaseCameraConfig, LaunchCameraConfig } from '@/config/camera';

export type GroundHeightFn = (x: number, z: number) => number;

/** Where the camera wants to be this frame. */
export interface CameraTarget {
  readonly position: Vector3;
  readonly lookAt: Vector3;
  fovDeg: number;
}

/** Smoothed camera state carried between frames. */
export interface CameraState extends CameraTarget {
  initialized: boolean;
}

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const EPS = 1e-6;
const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpDir = new Vector3();
const tmpFwd = new Vector3();
const tmpSide = new Vector3();

export const createCameraState = (): CameraState => ({
  position: new Vector3(),
  lookAt: new Vector3(),
  fovDeg: 60,
  initialized: false,
});

/** Blend of nose (+Z) and velocity direction by speed; falls back to the nose if degenerate. */
export const headingDirection = (s: KinematicSnapshot, blendSpeedMps: number, out: Vector3): Vector3 => {
  const nose = tmpA.copy(FORWARD).applyQuaternion(s.orientation);
  const speed = s.velocity.length();
  if (speed < EPS) return out.copy(nose).normalize();
  const w = clamp(speed / blendSpeedMps, 0, 1);
  out.copy(nose).lerp(tmpB.copy(s.velocity).divideScalar(speed), w);
  return out.lengthSq() < EPS ? out.copy(nose).normalize() : out.normalize();
};

/** FOV widens linearly with speed between fovSpeedMinMps and fovSpeedMaxMps. */
export const fovForSpeed = (speedMps: number, c: ChaseCameraConfig): number =>
  lerp(c.baseFovDeg, c.maxFovDeg, inverseLerp(c.fovSpeedMinMps, c.fovSpeedMaxMps, speedMps));

/** Behind (−d̂·distance) and above (world up), looking ahead along d̂. */
export const computeChaseTarget = (s: KinematicSnapshot, c: ChaseCameraConfig, out: CameraTarget): CameraTarget => {
  const d = headingDirection(s, c.velocityBlendSpeedMps, tmpDir);
  out.position.copy(s.position).addScaledVector(d, -c.distanceM).addScaledVector(UP, c.heightM);
  out.lookAt.copy(s.position).addScaledVector(d, c.lookAheadM).addScaledVector(UP, c.lookHeightM);
  out.fovDeg = fovForSpeed(s.velocity.length(), c);
  return out;
};

/** Flatten a local axis onto the ground plane; fallback if it points straight up/down. */
const flatAxis = (local: Vector3, pose: Pose, fallback: Vector3, out: Vector3): Vector3 => {
  out.copy(local).applyQuaternion(pose.orientation).setY(0);
  return out.lengthSq() < EPS ? out.copy(fallback) : out.normalize();
};

/** Side view of the launcher before launch. */
export const computeLaunchTarget = (pose: Pose, c: LaunchCameraConfig, out: CameraTarget): CameraTarget => {
  const fwd = flatAxis(FORWARD, pose, FORWARD, tmpFwd);
  const side = tmpSide.crossVectors(UP, fwd); // == launcher +X when level
  out.position
    .copy(pose.position)
    .addScaledVector(side, c.sideOffsetM)
    .addScaledVector(UP, c.heightM)
    .addScaledVector(fwd, -c.backOffsetM);
  out.lookAt.copy(pose.position).addScaledVector(UP, c.lookHeightM);
  out.fovDeg = c.fovDeg;
  return out;
};

/** Exponential smoothing factor 1 − e^(−rate·dt): framerate independent. */
export const smoothingFactor = (ratePerS: number, dtS: number): number => 1 - Math.exp(-ratePerS * dtS);

export const dampScalar = (current: number, target: number, ratePerS: number, dtS: number): number =>
  current + (target - current) * smoothingFactor(ratePerS, dtS);

export const dampVector3 = (current: Vector3, target: Vector3, ratePerS: number, dtS: number): Vector3 =>
  current.lerp(target, smoothingFactor(ratePerS, dtS));

/** y ≥ ground(x, z) + clearance. Mutates and returns `p`. */
export const clampAboveGround = (p: Vector3, groundHeightAt: GroundHeightFn, clearanceM: number): Vector3 => {
  const minY = groundHeightAt(p.x, p.z) + clearanceM;
  if (p.y < minY) p.y = minY;
  return p;
};

/** Advance the smoothed state toward `target` (snaps when not yet initialized), then clamp above ground. */
export const stepCameraState = (
  state: CameraState,
  target: CameraTarget,
  dtS: number,
  rates: CameraSmoothingConfig,
  groundHeightAt: GroundHeightFn,
  clearanceM: number,
  maxDtS: number,
): CameraState => {
  const dt = clamp(dtS, 0, maxDtS);
  if (!state.initialized) {
    state.position.copy(target.position);
    state.lookAt.copy(target.lookAt);
    state.fovDeg = target.fovDeg;
    state.initialized = true;
  } else {
    dampVector3(state.position, target.position, rates.positionRatePerS, dt);
    dampVector3(state.lookAt, target.lookAt, rates.lookAtRatePerS, dt);
    state.fovDeg = dampScalar(state.fovDeg, target.fovDeg, rates.fovRatePerS, dt);
  }
  clampAboveGround(state.position, groundHeightAt, clearanceM);
  return state;
};
