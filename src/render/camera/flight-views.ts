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
  size: number | { length: number; span: number } = 5.6,
  payloadReleased = false,
) {
  const eye = camera.position;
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
  if (typeof size === 'number') {
    const fit = Math.max(1, 0.9 / camera.aspect) * Math.max(0.75, size / 9);
    eye.multiplyScalar(fit).add(pose.position);
    clampAboveGround(eye, terrain, CAMERA_CONFIG.groundClearanceM);
  } else {
    // Fit a sphere around the planform so banking cannot clip the wingtips.
    const diameter = payloadReleased ? 2 : Math.hypot(size.length, size.span);
    const distance = (diameter * (mode === 'wide' ? 2.4 : 1.6)) / Math.min(1, camera.aspect);
    const clearance = Math.min(CAMERA_CONFIG.groundClearanceM, diameter * 0.5);
    const radius = Math.max(camera.near + diameter * 0.6, distance);
    eye.setLength(radius).add(pose.position);
    clampAboveGround(eye, terrain, clearance);
    // A vertical climb can put the chase eye underground. Move back along
    // its horizontal bearing to recover the distance lost to the clamp.
    if (eye.distanceToSquared(pose.position) < radius * radius - 1e-8) {
      const dy = eye.y - pose.position.y;
      eye.sub(pose.position).setY(0);
      if (eye.lengthSq() < 1e-8) eye.z = -1;
      eye
        .setLength(Math.sqrt(radius * radius - dy * dy))
        .setY(dy)
        .add(pose.position);
      clampAboveGround(eye, terrain, clearance);
    }
  }
  camera.up.copy(up);
  camera.lookAt(pose.position);
  if (camera.fov !== 47) {
    camera.fov = 47;
    camera.updateProjectionMatrix();
  }
}
