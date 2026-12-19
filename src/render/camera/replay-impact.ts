/** Seekable blast and collapse shot. See docs/specs/replay-impact.md. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CAMERA_CONFIG } from '@/config/camera';
import type { CameraChoice } from '@/config/flight-options';
import type { GroundHeightFn } from './chase-camera-math';
import { setTreeClearance } from '../environment/tree-clearance';
import type { CourseTarget } from '@/config/target-course';
import { frameSignatureImpact } from './signature-impact';

const aim = new Vector3();

export function frameReplayImpact(
  camera: PerspectiveCamera,
  point: Vector3,
  velocity: Vector3,
  size: number,
  elapsedS: number,
  angle: CameraChoice,
  groundHeightAt: GroundHeightFn,
  reduced: boolean,
  airborne = false,
  direct?: CourseTarget | null,
): void {
  if (
    !airborne &&
    angle === 'chase' &&
    frameSignatureImpact(camera, point, size, elapsedS, groundHeightAt, reduced, direct)
  ) {
    setTreeClearance(camera, point, -1.75);
    return;
  }
  const floor = airborne ? point.y : groundHeightAt(point.x, point.z);
  const height = Math.max(0, point.y - floor);
  const span = Math.max(18, size, height * 1.4);
  const pull = reduced ? 1 : 1 - Math.exp(-Math.max(0, elapsedS) * 1.8);
  const arc = reduced ? 1 : MathUtils.smoothstep(elapsedS, 0, 3.2);
  const wide = angle === 'wide';
  let bearing = Math.PI;
  if (angle === 'profile') bearing = -1.37;
  else if (wide) bearing = 0.36;
  else if (angle === 'orbit') bearing = 0.65 + arc * 0.76;
  else if (Math.hypot(velocity.x, velocity.z) > 0.01) bearing = Math.atan2(-velocity.x, -velocity.z);
  if (angle !== 'orbit') bearing += 0.09 * arc;

  // A high strike needs space for both the rising fireball and the street below it.
  const rooftop = height * (1 - 0.45 * arc);
  const range = (span + 0.74 * rooftop) * Math.max(1, 0.93 / camera.aspect) * (wide ? 1.32 : 1);
  const distance = range * (1.32 + 0.2 * pull);
  const dx = Math.sin(bearing) * distance;
  const dz = Math.cos(bearing) * distance;
  const eye = camera.position;
  aim.copy(point).setY(floor + span * (0.24 + 0.04 * arc) + 0.36 * rooftop);
  if (airborne) aim.y = point.y;
  eye.set(point.x + dx, aim.y + range * ((wide ? 0.84 : 0.5) + 0.28 * pull), point.z + dz);

  // Raise the eye enough to see the floor across intervening terrain.
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const ground = groundHeightAt(point.x + dx * t, point.z + dz * t);
    eye.y = Math.max(eye.y, floor + (ground - floor) / t + CAMERA_CONFIG.groundClearanceM);
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(aim);
  setTreeClearance(camera, point, -1.75);
  if (camera.fov !== 47) {
    camera.fov = 47;
    camera.updateProjectionMatrix();
  }
}
