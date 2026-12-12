/** Render interpolation between previous and current sim tick. Spec: docs/specs/architecture.md §3 */
import { Quaternion, Vector3 } from 'three';
import type { KinematicSnapshot } from '@/core';
import { renderOrientation, type MissileState } from '@/sim';

const current = new Quaternion();

export function interpolateSnapshot(
  state: MissileState,
  alpha: number,
  out: { position: Vector3; orientation: Quaternion; velocity: Vector3 } = {
    position: new Vector3(),
    orientation: new Quaternion(),
    velocity: new Vector3(),
  },
): KinematicSnapshot {
  out.position.lerpVectors(state.prevPosition, state.position, alpha);
  renderOrientation(state, current);
  out.orientation.slerpQuaternions(state.prevOrientation, current, alpha);
  out.velocity.copy(state.velocity);
  return out;
}
