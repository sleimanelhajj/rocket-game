import { BoxGeometry, BufferGeometry, Group, InstancedMesh, PerspectiveCamera } from 'three/webgpu';
import { createIslandWorld } from '@/sim/world/island-world';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { distantSward } from './ground-cover';
import { createVerge } from './verge';
import { VegetationView } from './vegetation-view';

it('uses a padded frustum, invalidating only after meaningful translation, rotation or zoom', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 4000);
  const view = new VegetationView();
  expect(view.update(camera)).toBe(true);
  expect(view.visible(0, 0, -120, 2)).toBe(true);
  expect(view.visible(0, 0, 120, 2)).toBe(false);
  camera.position.x += 3;
  camera.rotateY(0.02);
  expect(view.update(camera)).toBe(false);
  camera.position.x += 2;
  expect(view.update(camera)).toBe(true);
  camera.lookAt(5, 0, 100);
  expect(view.update(camera)).toBe(true);
  expect(view.visible(0, 0, 120, 2)).toBe(true);
  expect(view.visible(0, 0, -120, 2)).toBe(false);
  camera.zoom = 3;
  camera.updateProjectionMatrix();
  expect(view.update(camera)).toBe(true);
  expect(view.update()).toBe(true);
  expect(view.visible(0, 0, -120, 2)).toBe(true);
});

it('keeps the original grass atlas corners and drops only distant bends and fine blades', () => {
  const source = new BufferGeometry();
  const cards = [0, 6, 12].flatMap((n) => [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4].map((i) => i + n));
  source.setIndex([...cards, ...Array<number>(14 * 9).fill(0)]);
  const proxy = distantSward(source)!;
  expect([...proxy.index!.array]).toEqual([0, 1, 5, 0, 5, 4, 6, 7, 11, 6, 11, 10, 12, 13, 17, 12, 17, 16]);
  expect(source.index!.count).toBe(162);
  const unknown = new BoxGeometry();
  expect(distantSward(unknown)).toBeUndefined();
  unknown.dispose();
  proxy.dispose();
  source.dispose();
});

it('restores the same verge after a full camera turn and skips stationary buffer uploads', () => {
  const root = new Group();
  const verge = createVerge(root, 22);
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 40 });
  const focus = { x: 0, y: world.launchPad.heightM, z: 0 };
  const camera = new PerspectiveCamera(55, 1.78, 0.2, 2000);
  camera.position.set(0, focus.y + 2, 0);
  const update = () => verge.update(world, focus, true, camera);
  update();
  const meshes = root.children[0]!.children as InstancedMesh[];
  const first = meshes.map((m) => m.instanceMatrix.version);
  const positions = () => meshes.map((m) => Array.from(m.instanceMatrix.array.slice(0, m.count * 16)));
  const a = positions();
  update();
  expect(meshes.map((m) => m.instanceMatrix.version)).toEqual(first);
  camera.rotateY(Math.PI);
  update();
  expect(positions()).not.toEqual(a);
  camera.rotateY(Math.PI);
  update();
  expect(positions()).toEqual(a);
  verge.dispose();
  expect(root.children).toHaveLength(0);
});
