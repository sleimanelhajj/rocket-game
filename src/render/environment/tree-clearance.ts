/** Camera-only clearance for Distance Run, including the impact view. Spec: vegetation.md §3. */
import { Vector4, type Camera, type Vector3 } from 'three/webgpu';
import { positionWorld, uniform } from 'three/tsl';

const disabled = new Vector4(0, 0, 0, 0);
const byCamera = new WeakMap<Camera, Vector4>();

export function treeClearance(camera: Camera | null) {
  return (camera && byCamera.get(camera)) ?? disabled;
}

export function setTreeClearance(camera: Camera, target: Vector3 | null, margin = 3) {
  if (!target) {
    byCamera.delete(camera);
    return;
  }
  let sphere = byCamera.get(camera);
  if (!sphere) {
    sphere = new Vector4();
    byCamera.set(camera, sphere);
  }
  const eye = camera.position;
  const radius = Math.max(0, eye.distanceTo(target) * 0.5 + margin);
  sphere.set((eye.x + target.x) / 2, (eye.y + target.y) / 2, (eye.z + target.z) / 2, radius * radius);
}

// Shadow cameras and menu renders keep the whole tree. No per-instance CPU scan.
const sphere = uniform(disabled).onRenderUpdate(({ camera }) => treeClearance(camera));
const offset = positionWorld.sub(sphere.xyz);
export const visibleTree = offset.dot(offset).greaterThanEqual(sphere.w);
