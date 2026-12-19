/** Shared direct-hit shot. Spec: docs/specs/camera.md §2.6. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { CourseTarget } from '@/config/target-course';
import { CAMERA_CONFIG } from '@/config/camera';
import type { GroundHeightFn } from './chase-camera-math';

const aim = new Vector3();

export function frameSignatureImpact(
  camera: PerspectiveCamera,
  point: Vector3,
  size: number,
  age: number,
  ground: GroundHeightFn,
  reduced: boolean,
  target?: CourseTarget | null,
): boolean {
  if (!target) return false;
  const {
    model,
    x,
    y,
    z,
    size: [w, h, d],
  } = target;
  const tower = model === 'Command' && target.briefing === 'CityHQ';
  if (!tower && model !== 'Hangar' && model !== 'Headquarters' && model !== 'Radar') return false;
  // Both city sites have a sight line between blocks at 113 degrees from +Z.
  // Elsewhere, keep the blast on the far side of the frame from the clear bay.
  const bearing = tower
    ? MathUtils.degToRad(113)
    : (point.x > x ? -1 : 1) * (model === 'Hangar' ? 0.62 : 0.91);
  const sx = Math.sin(bearing),
    sz = Math.cos(bearing);
  const drift = reduced ? 0 : MathUtils.smootherstep(age, 0.75, 2.9);
  const span = Math.max(w, h, d);
  // Keep room for the initial flash without letting late-game plume sizes dwarf the target.
  const spread = Math.max(span, Math.min(size, span * 2));
  const width = Math.abs(sx) * d + Math.abs(sz) * w;
  const depth = Math.abs(sx) * w + Math.abs(sz) * d;
  const fit = Math.max((1.48 * width) / camera.aspect, 1.44 * h, 0.91 * spread);
  const range = Math.max(fit + depth * 0.5, size * 0.82) * (1 + 0.14 * drift);
  aim.set(x, y + h * 0.5 + spread * (0.045 + 0.12 * drift), z);
  const eye = camera.position;
  const elevation = tower ? 0.54 : model === 'Hangar' ? 0.31 : 0.44;
  eye.set(x + sx * range, aim.y + range * (elevation + 0.05 * drift), z + sz * range);
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const floor = ground(x + sx * range * t, z + sz * range * t);
    eye.y = Math.max(eye.y, y + (floor - y) / t + CAMERA_CONFIG.groundClearanceM);
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(aim);
  if (camera.fov !== 47) {
    camera.fov = 47;
    camera.updateProjectionMatrix();
  }
  return true;
}
