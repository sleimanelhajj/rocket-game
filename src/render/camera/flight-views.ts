/** Alternate views on the existing single camera. Spec: flight-presentation.md. */
import { Vector3, type PerspectiveCamera } from 'three';
import type { CameraChoice } from '@/config/flight-options';
import type { KinematicSnapshot } from '@/core';
import { CAMERA_CONFIG } from '@/config/camera';
import { clampAboveGround, type GroundHeightFn } from './chase-camera-math';

const forward = new Vector3();
const up = new Vector3(0, 1, 0);
export function flightView(
  camera: PerspectiveCamera,
  pose: KinematicSnapshot,
  mode: CameraChoice,
  seconds: number,
  terrain: GroundHeightFn,
  length = 5.6,
) {
  const eye = camera.position;
  const fit = Math.max(1, 0.9 / camera.aspect) * Math.max(0.75, length / 9);
  forward.set(0, 0, 1).applyQuaternion(pose.orientation);
  if (mode === 'orbit') {
    const azimuth = seconds * 0.32 + 0.65;
    eye.set(Math.sin(azimuth) * 16, 4 + 2 * Math.sin(seconds * 0.24), Math.cos(azimuth) * 16);
  } else if (mode === 'profile') {
    // A fixed lateral shot avoids side changes when the subject passes through vertical.
    eye.set(-15, 2, 3);
  } else if (mode === 'wide') {
    eye.set(9, 12, 24);
  } else {
    eye.set(0, 3, -13).applyQuaternion(pose.orientation);
    if (Math.abs(forward.y) > 0.99) eye.x += 3;
  }
  eye.multiplyScalar(fit).add(pose.position);
  clampAboveGround(eye, terrain, CAMERA_CONFIG.groundClearanceM);
  camera.up.copy(up);
  camera.lookAt(pose.position);
  if (camera.fov !== 47) {
    camera.fov = 47;
    camera.updateProjectionMatrix();
  }
}
