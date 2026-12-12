import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { setTreeClearance, treeClearance } from './tree-clearance';

it('clears only foreground tree fragments for the active camera and restores them on exit', () => {
  const camera = new PerspectiveCamera();
  const other = new PerspectiveCamera();
  const target = new Vector3(12, 2, -3);
  camera.position.set(2, 2, -3);
  expect(treeClearance(camera).w).toBe(0);
  setTreeClearance(camera, target);
  const sphere = treeClearance(camera);
  expect(sphere.toArray()).toEqual([7, 2, -3, 64]);
  expect(treeClearance(other).w).toBe(0);
  expect(treeClearance(null).w).toBe(0);
  target.y = 10;
  setTreeClearance(camera, target);
  expect(treeClearance(camera)).toBe(sphere);
  expect(sphere.y).toBe(6);
  expect(sphere.w).toBeCloseTo((Math.sqrt(41) + 3) ** 2);
  setTreeClearance(camera, null);
  expect(treeClearance(camera).w).toBe(0);
});
