import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { getGraphicsSettings } from '@/config/graphics';
import { createIslandWorld, createDistanceWorld } from '@/sim/world';
import * as materials from '../materials/material-factory';
import * as vegetation from './vegetation-models';
import { createIslandEnvironment } from './island-environment';

afterEach(() => vi.restoreAllMocks());

it('hides the mountains before submission and restores them in time for impact shake', () => {
  const scene = new Scene();
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  const env = createIslandEnvironment(scene, world, getGraphicsSettings('low', { vegetation: 'off' }));
  const range = scene.getObjectByName('outer-limestone-range') as Mesh;
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 3600);
  const draw = (pitch: number) => {
    camera.rotation.x = pitch;
    env.update(camera.position, camera);
    return range.visible;
  };
  try {
    expect(draw(-Math.PI / 2)).toBe(false);
    expect(draw((-26 * Math.PI) / 180)).toBe(true);
    Reflect.apply(range.onBeforeRender, range, [null, scene, camera]);
    expect(range.geometry.drawRange.count).toBeGreaterThan(0);
    expect(draw(0)).toBe(true);
    expect(range.geometry.drawRange.count).toBeGreaterThan(0);
    env.setQuality(getGraphicsSettings('low', { vegetation: 'off', fog: false }));
    expect(draw(0)).toBe(false);
  } finally {
    env.dispose();
  }
});

it('uses the active island maximum to restore shadows even at a fixed high focus', () => {
  const base = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  base.heightfield.heights.fill(26);
  const course = createDistanceWorld(base);
  const heights = base.heightfield.heights.slice();
  heights[1] = 800;
  const wide = { ...course, heightfield: { ...course.heightfield, heights } };
  const env = createIslandEnvironment(
    new Scene(),
    base,
    getGraphicsSettings('medium', { vegetation: 'off' }),
  );
  const focus = { x: 0, y: 1450, z: 0 };
  try {
    env.update(focus);
    expect(env.sun.shadow.autoUpdate).toBe(false);
    env.setWorld(wide);

    expect(env.sun.shadow.autoUpdate).toBe(true);
    env.update(focus);
    expect(env.sun.shadow.intensity).toBe(1);
    env.setWorld(base);
    expect(env.sun.shadow.autoUpdate).toBe(false);
    env.update({ ...focus, y: 30 });
    expect(env.sun.shadow.autoUpdate).toBe(true);
    expect(env.sun.shadow.intensity).toBe(1);
  } finally {
    env.dispose();
  }
});

it('switches native terrain fields in place, retaining material, water and vegetation resources', async () => {
  const scene = new Scene();
  const world = createIslandWorld({
    ...ENVIRONMENT_CONFIG,
    halfExtentM: 5000,
    cellsPerSide: 100,
    launchPad: { ...ENVIRONMENT_CONFIG.launchPad, centerZ: 2600, heightM: 26, flatRadiusM: 30 },
  });
  world.heightfield.heights.fill(26);
  const course = createDistanceWorld(world);
  const wide = {
    ...course,
    heightfield: { ...course.heightfield, heights: world.heightfield.heights.slice() },
    groundHeightAt: () => 26,
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const material = new MeshBasicMaterial();
  const parts = [{ geometry, material }];
  const names = ['Tree_Pine', 'Tree_Broadleaf', 'Rock_A', 'Grass_A', 'Bush_A'];
  const models = Promise.resolve(new Map(names.map((name) => [name, parts])));
  const load = vi.spyOn(vegetation, 'lazyVegetationModels').mockReturnValue(() => models);
  const water = vi.spyOn(materials, 'createWaterMaterial');
  const env = createIslandEnvironment(scene, world, getGraphicsSettings('medium'));
  const terrain = env.root.getObjectByName('terrain');
  const chunks = terrain?.children.map((m) => (m as Mesh).geometry);
  const groundMaterial = (terrain?.children[0] as Mesh).material;
  const pad = env.root.getObjectByName('launch-pad')?.children[0];
  const padPosition = () => pad?.getWorldPosition(new Vector3());
  const sky = env.root.getObjectByName('sky');
  const ocean = env.root.getObjectByName('water') as Mesh;
  const seaMaterial = ocean.material;
  const depth = water.mock.calls[0]![1]!.depthTexture!;
  const initialVersion = depth.version;
  const depthScale = water.mock.calls[0]?.[1]?.mapHalfExtentM;
  const layer = (name: string) => env.root.getObjectByName(name)?.children[0] as InstancedMesh;
  const focus = { x: 0, y: 27, z: 2600 };
  try {
    await env.ready();
    env.update(focus);
    const trees = layer('scatter');
    const grass = layer('ground-cover');
    expect(padPosition()?.z).toBe(2600);
    expect(grass.count).toBeGreaterThan(0);
    expect(() => env.setWorld({ ...world, seaLevel: 5 })).toThrow('grid, mask and sea data');
    expect(padPosition()?.z).toBe(2600);
    env.setWorld(wide);
    expect(depth.version).toBeGreaterThan(initialVersion);
    env.update({ ...focus, z: 10400 });
    expect(terrain?.scale.toArray()).toEqual([1, 1, 1]);
    expect(terrain?.children).toHaveLength(2);
    terrain?.children.forEach((m) => {
      expect(chunks).not.toContain((m as Mesh).geometry);
      expect((m as Mesh).material).toBe(groundMaterial);
    });
    expect(padPosition()?.z).toBe(10400);
    expect(pad?.getWorldScale(new Vector3()).toArray()).toEqual([1, 1, 1]);
    expect(sky?.position.z).toBe(10400);
    expect(ocean.position.z).toBe(10400);
    expect(ocean.material).toBe(seaMaterial);
    expect(depthScale).toMatchObject({ value: 20000 });
    expect(layer('scatter')).toBe(trees);
    expect(layer('ground-cover')).toBe(grass);
    expect(trees.count).toBeGreaterThan(0);
    const transform = new Matrix4();
    trees.getMatrixAt(0, transform);
    expect(new Vector3().setFromMatrixPosition(transform).z).toBeGreaterThan(8400);
    expect(grass.count).toBeGreaterThan(0);
    grass.getMatrixAt(0, transform);
    expect(new Vector3().setFromMatrixPosition(transform).z).toBeGreaterThan(9400);
    // New worlds stream foreground cells first. Wait for the stationary
    // outer cells to settle before checking that setWorld is a no-op.
    const first = grass.instanceMatrix.version;
    for (let i = 0; i < 12; i++) {
      const previous = grass.instanceMatrix.version;
      env.update({ ...focus, z: 10400 });
      if (grass.instanceMatrix.version === previous) break;
    }
    const stamp = grass.instanceMatrix.version;
    expect(stamp).toBeGreaterThan(first);
    env.setWorld(wide);
    env.update({ ...focus, z: 10400 });
    expect(grass.instanceMatrix.version).toBe(stamp);
    env.setQuality(getGraphicsSettings('low', { clouds: false, fog: false }));
    env.setQuality(getGraphicsSettings('medium'));
    env.update({ ...focus, z: -90000 });
    expect(env.root.getObjectByName('sky')?.position.z).toBe(-90000);
    expect(water.mock.calls.at(-1)?.[1]?.mapHalfExtentM).toBe(depthScale);
    env.setWorld(world);
    env.update(focus);
    expect(depthScale).toMatchObject({ value: 5000 });
    expect(terrain?.scale.toArray()).toEqual([1, 1, 1]);
    expect(padPosition()?.z).toBe(2600);
    expect(env.root.getObjectByName('sky')?.position.z).toBe(0);
    expect(load).toHaveBeenCalledOnce();
    expect(scene.children).toHaveLength(1);
  } finally {
    env.dispose();
  }
  expect(scene.children).toHaveLength(0);
});

it.each([false, true])('streams a wide view and preserves contact peaks (direct course %s)', checkCourse);

function checkCourse(direct: boolean) {
  const base = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 300, halfExtentM: 1500 });
  base.heightfield.heights.fill(8);
  const course = createDistanceWorld(base);
  const heights = base.heightfield.heights.slice();
  heights[151 * 301 + 151] = 380; // Odd indices would be skipped by stride 2.
  const wide = { ...course, heightfield: { ...course.heightfield, heights } };
  const quality = getGraphicsSettings('low', { fog: false, clouds: false, vegetation: 'off' });
  const water = vi.spyOn(materials, 'createWaterMaterial');
  const env = createIslandEnvironment(new Scene(), direct ? wide : base, quality);
  const terrain = env.root.getObjectByName('terrain')!;
  const camera = new PerspectiveCamera(75, 5, 0.5, 1067);
  const focus = { x: 0, y: 9, z: 0 };
  camera.position.set(0, 9, 0);
  const hasPeak = () =>
    terrain.children.some((mesh) => {
      const p = (mesh as Mesh).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        if (p.getX(i) === 40 && p.getZ(i) === 40 && p.getY(i) === 380) return true;
      }
      return false;
    });
  try {
    if (direct) expect(terrain.children).toHaveLength(0);
    else env.setWorld(wide);
    const pad = env.root.getObjectByName('launch-pad')!.children[0]!;
    expect(pad.getWorldPosition(new Vector3()).z).toBe(wide.launchPad.z);
    expect(water.mock.calls[0]![1]!.mapHalfExtentM).toMatchObject({ value: wide.halfExtent });
    env.update(focus, camera);
    expect(terrain.children.length).toBeGreaterThan(4);
    expect(terrain.children.length).toBeLessThan(36);
    expect(hasPeak()).toBe(true);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    env.update(focus, camera);
    expect(terrain.children.length).toBe(16);
    env.setQuality(getGraphicsSettings('high', { vegetation: 'off' }));
    env.update(focus, camera);
    expect(env.root.getObjectByName('sky')?.position.y).toBe(focus.y);
    expect(hasPeak()).toBe(true);
    env.setWorld(base);
    env.update(focus, camera);
    expect(hasPeak()).toBe(false);
    expect(terrain.children.length).toBe(36);
  } finally {
    env.dispose();
  }
}
