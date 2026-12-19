import { Vector3, type PerspectiveCamera } from 'three/webgpu';
import { targetPose } from '@/sim/world/target-course';
import type { CourseTarget, TargetMarker } from '@/config/target-course';

const viewPoint = new Vector3();

/** HUD projection only. Markers survive the scenery far plane and camera turns. */
export function projectMarker(
  camera: PerspectiveCamera,
  site: CourseTarget,
  seconds: number,
  from: { x: number; y: number; z: number },
): TargetMarker {
  const pose = targetPose(site, seconds);
  const y = pose.y + site.size[1] / 2;
  return projectPoint(camera, pose.x, y, pose.z, from);
}
export function projectPoint(
  camera: PerspectiveCamera,
  x: number,
  y: number,
  z: number,
  from: { x: number; y: number; z: number },
): TargetMarker {
  const distance = Math.round(Math.hypot(from.x - x, from.z - z, from.y - y));
  camera.updateMatrixWorld();
  viewPoint.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = viewPoint.z >= 0;
  viewPoint.z = -Math.max(0.001, Math.abs(viewPoint.z));
  viewPoint.applyMatrix4(camera.projectionMatrix);
  const dx = viewPoint.x;
  let dy = -viewPoint.y;
  if (behind && Math.hypot(dx, dy) < 0.001) dy = 1;
  const edge = Math.max(Math.abs(dx) / 0.84, Math.abs(dy) / 0.58);
  const outside = behind || edge > 1;
  const factor = outside ? 50 / edge : 50;
  return {
    x: 50 + dx * factor,
    y: 50 + dy * factor,
    direction: outside ? Math.atan2(dy, dx * camera.aspect) : null,
    distance,
  };
}
