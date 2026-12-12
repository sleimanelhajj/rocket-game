/**
 * Pure helpers for the GLB vehicle models: node validation, socket lookup, launcher alignment.
 * Spec: docs/specs/missile-view.md §3
 */
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three/webgpu';
import type { Pose } from '@/core';

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);

/** Names from `required` that are not found anywhere under `root`. */
export function findMissingNodes(root: Object3D, required: readonly string[]): string[] {
  return required.filter((name) => root.getObjectByName(name) === undefined);
}

/** Position of the named socket in the model root's own space (the root's transform is ignored). */
export function socketPositionInModel(root: Object3D, socketName: string): Vector3 {
  const socket = root.getObjectByName(socketName);
  if (!socket) throw new Error(`Model "${root.name}" has no socket "${socketName}"`);
  const m = new Matrix4();
  let o: Object3D | null = socket;
  while (o && o !== root) {
    o.updateMatrix();
    m.premultiply(o.matrix);
    o = o.parent;
  }
  return new Vector3().setFromMatrixPosition(m);
}

export interface LauncherPlacement {
  readonly position: Vector3;
  readonly quaternion: Quaternion;
}

/**
 * Yaw-only placement: turn the launcher to the launch pose's horizontal heading and move it so the
 * rail socket lands exactly on the launch pose position. The model stays level.
 */
export function computeLauncherPlacement(railSocket: Vector3, launchPose: Pose): LauncherPlacement {
  const fwd = FORWARD.clone().applyQuaternion(launchPose.orientation);
  const quaternion = new Quaternion().setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
  const position = launchPose.position.clone().sub(railSocket.clone().applyQuaternion(quaternion));
  return { position, quaternion };
}
