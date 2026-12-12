/**
 * Missile state factories. Spec: docs/specs/flight-model.md §2.6, docs/specs/missile-baseline.md §2
 */
import { Vector3 } from 'three';
import type { MissileParams } from '@/config/missiles';
import type { Pose } from '@/core/contracts';
import type { MissileState } from './types';

const BODY_FORWARD = new Vector3(0, 0, 1);

/** A fresh missile resting on the launcher rail (`onLauncher`), full fuel. */
export function createMissileState(params: MissileParams, launchPose: Pose): MissileState {
  const orientation = launchPose.orientation.clone().normalize();
  return {
    phase: 'onLauncher',
    position: launchPose.position.clone(),
    velocity: new Vector3(),
    orientation,
    prevPosition: launchPose.position.clone(),
    prevOrientation: orientation.clone(),
    bodyRates: { pitch: 0, yaw: 0, roll: 0 },
    throttle: params.initialThrottle,
    fuelKg: params.fuelMaxKg,
    bankRad: 0,
    boostTimeLeftS: 0,
    gLoad: 1,
    crash: null,
    timeS: 0,
    tick: 0,
  };
}

/** Air start (debug sandbox, tests): phase `flight`, velocity along the pose's forward axis. */
export function createFlyingMissileState(params: MissileParams, pose: Pose, speedMps: number): MissileState {
  const state = createMissileState(params, pose);
  state.phase = 'flight';
  state.velocity.copy(BODY_FORWARD).applyQuaternion(state.orientation).multiplyScalar(speedMps);
  return state;
}
