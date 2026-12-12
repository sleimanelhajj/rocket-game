/**
 * Read-only outputs for render and HUD. Spec: docs/specs/flight-model.md §4
 */
import { Quaternion, Vector3 } from 'three';
import type { MissileParams } from '@/config/missiles';
import type { KinematicSnapshot } from '@/core/contracts';
import type { WorldQuery } from '@/sim/world/types';
import { surfaceHeightAt } from './collision';
import type { MissileHud, MissileState } from './types';

const BODY_FORWARD = new Vector3(0, 0, 1);
const bankQuat = new Quaternion();

/** Flight orientation with the cosmetic bank (roll about body forward) applied. */
export function renderOrientation(state: MissileState, out: Quaternion): Quaternion {
  return out.copy(state.orientation).multiply(bankQuat.setFromAxisAngle(BODY_FORWARD, state.bankRad));
}

export interface MutableKinematicSnapshot extends KinematicSnapshot {
  readonly position: Vector3;
  readonly orientation: Quaternion;
  readonly velocity: Vector3;
}

/** Copies the render pose into `out` (or a new snapshot). Never aliases state vectors. */
export function toKinematicSnapshot(state: MissileState, out?: MutableKinematicSnapshot): KinematicSnapshot {
  const snap = out ?? { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };
  snap.position.copy(state.position);
  snap.velocity.copy(state.velocity);
  renderOrientation(state, snap.orientation);
  return snap;
}

export function getMissileHud(state: MissileState, params: MissileParams, world: WorldQuery): MissileHud {
  const p = state.position;
  return {
    phase: state.phase,
    speedMps: state.velocity.length(),
    altitudeM: p.y - surfaceHeightAt(world, p.x, p.z),
    fuelFraction: params.fuelMaxKg > 0 ? state.fuelKg / params.fuelMaxKg : 0,
    throttle: state.throttle,
    gLoad: state.gLoad,
  };
}
