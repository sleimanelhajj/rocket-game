import { Quaternion, Vector3 } from 'three';
import { CAMERA_CONFIG } from '@/config/camera';
import type { KinematicSnapshot } from '@/core';
import {
  clampAboveGround,
  computeChaseTarget,
  computeLaunchTarget,
  createCameraState,
  dampScalar,
  dampVector3,
  fovForSpeed,
  headingDirection,
  smoothingFactor,
  stepCameraState,
  type CameraTarget,
} from './chase-camera-math';

const C = CAMERA_CONFIG.chase;
const flat = (): number => 0;
const snap = (pos: Vector3, vel: Vector3, q = new Quaternion()): KinematicSnapshot => ({
  position: pos,
  orientation: q,
  velocity: vel,
});
const target = (): CameraTarget => ({ position: new Vector3(), lookAt: new Vector3(), fovDeg: 60 });

describe('headingDirection', () => {
  it('follows the nose (+Z) when stationary', () => {
    const d = headingDirection(snap(new Vector3(), new Vector3()), C.velocityBlendSpeedMps, new Vector3());
    expect(d.z).toBeCloseTo(1);
  });

  it('follows velocity at speed', () => {
    const d = headingDirection(snap(new Vector3(), new Vector3(200, 0, 0)), C.velocityBlendSpeedMps, new Vector3());
    expect(d.x).toBeCloseTo(1);
  });

  it('falls back to the nose when velocity opposes it exactly at half blend', () => {
    const v = new Vector3(0, 0, -C.velocityBlendSpeedMps / 2);
    const d = headingDirection(snap(new Vector3(), v), C.velocityBlendSpeedMps, new Vector3());
    expect(d.length()).toBeCloseTo(1);
    expect(d.z).toBeCloseTo(1);
  });
});

describe('computeChaseTarget', () => {
  it('places the camera behind and above along the flight direction', () => {
    const t = computeChaseTarget(snap(new Vector3(0, 100, 0), new Vector3(0, 0, 200)), C, target());
    expect(t.position.x).toBeCloseTo(0);
    expect(t.position.y).toBeCloseTo(100 + C.heightM);
    expect(t.position.z).toBeCloseTo(-C.distanceM);
    expect(t.lookAt.z).toBeCloseTo(C.lookAheadM);
  });
});

describe('fovForSpeed', () => {
  it('widens with speed and clamps', () => {
    expect(fovForSpeed(0, C)).toBe(C.baseFovDeg);
    expect(fovForSpeed(C.fovSpeedMaxMps * 2, C)).toBe(C.maxFovDeg);
    const mid = fovForSpeed((C.fovSpeedMinMps + C.fovSpeedMaxMps) / 2, C);
    expect(mid).toBeCloseTo((C.baseFovDeg + C.maxFovDeg) / 2);
    expect(fovForSpeed(200, C)).toBeGreaterThan(fovForSpeed(100, C));
  });
});

describe('smoothing', () => {
  it('is 0 at dt 0 and approaches 1 for large dt', () => {
    expect(smoothingFactor(10, 0)).toBe(0);
    expect(smoothingFactor(10, 100)).toBeCloseTo(1);
  });

  it('is framerate independent: two half steps equal one full step', () => {
    const full = dampScalar(0, 10, 8, 0.1);
    const half = dampScalar(dampScalar(0, 10, 8, 0.05), 10, 8, 0.05);
    expect(half).toBeCloseTo(full, 10);

    const a = new Vector3(0, 0, 0);
    const b = new Vector3(0, 0, 0);
    const goal = new Vector3(5, -3, 9);
    dampVector3(a, goal, 8, 0.1);
    dampVector3(b, goal, 8, 0.05);
    dampVector3(b, goal, 8, 0.05);
    expect(b.distanceTo(a)).toBeLessThan(1e-9);
  });
});

describe('clampAboveGround', () => {
  it('lifts a point below ground + clearance and leaves higher points alone', () => {
    const ground = (x: number): number => x * 0.5;
    expect(clampAboveGround(new Vector3(10, 0, 0), ground, 1.5).y).toBeCloseTo(6.5);
    expect(clampAboveGround(new Vector3(10, 50, 0), ground, 1.5).y).toBe(50);
  });
});

describe('stepCameraState', () => {
  const rates = CAMERA_CONFIG.smoothing;

  it('snaps on first update, then smooths toward a moving target', () => {
    const s = createCameraState();
    const t = target();
    t.position.set(0, 10, 0);
    stepCameraState(s, t, 1 / 60, rates, flat, 1, CAMERA_CONFIG.maxDtS);
    expect(s.position.y).toBeCloseTo(10);
    t.position.set(0, 20, 0);
    stepCameraState(s, t, 1 / 60, rates, flat, 1, CAMERA_CONFIG.maxDtS);
    expect(s.position.y).toBeGreaterThan(10);
    expect(s.position.y).toBeLessThan(20);
  });

  it('never leaves the camera below ground, even mid-smoothing', () => {
    const s = createCameraState();
    const t = target();
    t.position.set(0, 100, 0);
    stepCameraState(s, t, 1 / 60, rates, flat, 1, CAMERA_CONFIG.maxDtS);
    const hill = (): number => 500;
    for (let i = 0; i < 30; i++) {
      t.position.set(0, -50, i);
      stepCameraState(s, t, 1 / 60, rates, hill, 1.5, CAMERA_CONFIG.maxDtS);
      expect(s.position.y).toBeGreaterThanOrEqual(501.5 - 1e-9);
    }
  });

  it('keeps the camera above ground when the missile skims the terrain nose-down', () => {
    const s = createCameraState();
    const down = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2); // +Z → -Y
    const t = computeChaseTarget(snap(new Vector3(0, 2, 0), new Vector3(0, -300, 0), down), C, target());
    stepCameraState(s, t, 1 / 60, rates, flat, 1.5, CAMERA_CONFIG.maxDtS);
    expect(s.position.y).toBeGreaterThanOrEqual(1.5);
  });
});

describe('computeLaunchTarget', () => {
  it('frames the launcher from the side, looking at it', () => {
    const pose = { position: new Vector3(100, 20, 50), orientation: new Quaternion() };
    const L = CAMERA_CONFIG.launch;
    const t = computeLaunchTarget(pose, L, target());
    expect(t.position.x).toBeCloseTo(100 + L.sideOffsetM);
    expect(t.position.y).toBeCloseTo(20 + L.heightM);
    expect(t.position.z).toBeCloseTo(50 - L.backOffsetM);
    expect(t.lookAt.toArray()).toEqual([100, 20 + L.lookHeightM, 50]);
    expect(t.fovDeg).toBe(L.fovDeg);
  });

  it('stays horizontal for a launcher pitched up (vertical rail)', () => {
    const up = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2.5); // nose up
    const pose = { position: new Vector3(0, 0, 0), orientation: up };
    const t = computeLaunchTarget(pose, CAMERA_CONFIG.launch, target());
    expect(t.position.y).toBeCloseTo(CAMERA_CONFIG.launch.heightM);
  });
});
