import type { Quaternion, Vector3 } from 'three';

/** Position + orientation of a simulated body. Model forward is +Z (docs/specs/asset-pipeline.md §3). */
export interface Pose {
  readonly position: Vector3;
  readonly orientation: Quaternion;
}

/** Pose plus velocity, what cameras/effects need to follow a body. */
export interface KinematicSnapshot extends Pose {
  readonly velocity: Vector3;
}
