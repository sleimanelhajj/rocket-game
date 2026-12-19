import { vi } from 'vitest';
import {
  BoxGeometry,
  BufferGeometry,
  MeshBasicMaterial,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
} from 'three/webgpu';
import { getGraphicsSettings } from '@/config/graphics';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createIslandWorld } from '@/sim/world/island-world';
import * as placement from './ground-cover-placement';
import { createGroundCoverLayer, groundCoverFade, meadowEdge } from './ground-cover';

it('eases the meadow into the apron without a hard wall of tall grass', () => {
  expect(meadowEdge(32)).toBeCloseTo(0.35);
  expect(meadowEdge(44)).toBeGreaterThan(0.48);
  expect(meadowEdge(44)).toBeLessThan(0.75);
  expect(meadowEdge(57)).toBe(1);
});
it.each(['low', 'medium'] as const)(
  'grows grass on %s while keeping the service margin clear',
  async (tier) => {
    const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 50 });
    world.heightfield.heights.fill(12);
    const geometry = new BufferGeometry();
    const material = new MeshBasicMaterial();
    const parts = [{ geometry, material }];
    const models = Promise.resolve(
      new Map([
        ['Grass_A', parts],
        ['Bush_A', parts],
      ]),
    );
    const layer = createGroundCoverLayer(world, () => models);
    try {
      layer.setQuality(getGraphicsSettings(tier));
      await models;
      for (let i = 0; i < 12; i++) layer.update({ x: 0, y: 12, z: 0 });
      const grass = layer.group.children[0] as InstancedMesh;
      expect(grass.count).toBeGreaterThan(tier === 'low' ? 0 : 200);
      expect(grass.count).toBeLessThan(1800);
      const m = new Matrix4();
      for (let i = 0; i < grass.count; i++) {
        grass.getMatrixAt(i, m);
        expect(Math.hypot(m.elements[12], m.elements[14])).toBeGreaterThanOrEqual(32);
      }
      const bush = layer.group.children[1] as InstancedMesh;
      expect(bush.count).toBeGreaterThan(0);
      bush.getMatrixAt(0, m);
      expect(m.elements[13]).toBeLessThan(12);
    } finally {
      layer.dispose();
      geometry.dispose();
      material.dispose();
    }
  },
);

it('avoids height and cell queries in high flight and resumes over an elevated meadow', async () => {
  const world = createIslandWorld({
    ...ENVIRONMENT_CONFIG,
    halfExtentM: 600,
    cellsPerSide: 50,
    seaLevelM: 100,
  });
  world.heightfield.heights.fill(530);
  const ground = vi.spyOn(world, 'groundHeightAt');
  const scan = vi.spyOn(placement, 'groundCoverCellsAround');
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const parts = [{ geometry, material }];
  const models = Promise.resolve(
    new Map([
      ['Grass_A', parts],
      ['Bush_A', parts],
    ]),
  );
  const layer = createGroundCoverLayer(world, () => models);
  try {
    layer.setQuality(getGraphicsSettings('medium'));
    await models;
    for (let i = 0; i < 100; i++) layer.update({ x: i, y: 900, z: 0 });
    expect(ground).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
    expect(layer.group.visible).toBe(false);
    layer.update({ x: 200, y: 800, z: 0 });
    expect(ground).toHaveBeenCalledOnce();
    expect(scan).not.toHaveBeenCalled();
    layer.update({ x: 200, y: 760, z: 0 });
    expect(layer.group.visible).toBe(true);
    expect(layer.instanceCount()).toBeGreaterThan(0);
    expect((layer.group.children[0] as InstancedMesh).count).toBeGreaterThan(0);
  } finally {
    ground.mockRestore();
    scan.mockRestore();
    layer.dispose();
    geometry.dispose();
    material.dispose();
  }
});

// Spec: docs/specs/vegetation.md §3.5 (fade over the last part of the radius)
describe('groundCoverFade', () => {
  it('is 1 inside, 0 at and beyond the radius, smooth in between', () => {
    expect(groundCoverFade(0, 100, 0.3)).toBe(1);
    expect(groundCoverFade(70, 100, 0.3)).toBe(1);
    expect(groundCoverFade(85, 100, 0.3)).toBeCloseTo(0.5, 6);
    expect(groundCoverFade(100, 100, 0.3)).toBe(0);
    expect(groundCoverFade(150, 100, 0.3)).toBe(0);
  });
});

it('budgets cells on the first frame, model upgrade, world switch and return from altitude', async () => {
  const generate = vi
    .spyOn(placement, 'groundCoverPlacements')
    .mockImplementation((_, { rect }) => [
      { kind: 'grass', x: rect.x0, z: rect.z0, y: 30, scale: 1, yawRad: 0, shade: 0 },
    ]);
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const part = [{ geometry, material }];
  const models = Promise.resolve(
    new Map([
      ['Grass_A', part],
      ['Bush_A', part],
    ]),
  );
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 50000, cellsPerSide: 50 });
  world.heightfield.heights.fill(30);
  const layer = createGroundCoverLayer(world, () => models);
  const at = (z: number, y = 35) => layer.update({ x: 0, y, z });
  try {
    layer.setQuality(getGraphicsSettings('ultra'));
    at(26000);
    await models;
    expect(generate).toHaveBeenCalledTimes(6);
    expect(layer.instanceCount()).toBeGreaterThan(0);
    const first = generate.mock.calls.map(([, o]) => o.rect);
    generate.mockClear();
    const detailed = new Map(await models);
    detailed.set('Grass_B', part);
    layer.replaceModels(detailed);
    expect(generate).toHaveBeenCalledTimes(6);
    expect(generate.mock.calls.map(([, o]) => o.rect)).toEqual(first);
    expect(layer.instanceCount()).toBeGreaterThan(0);
    generate.mockClear();
    layer.setWorld(world);
    at(26000);
    expect(generate).toHaveBeenCalledTimes(6);
    const target = placement.groundCoverCellsAround(0, -15000, 180, 32);
    at(-15000, 500);
    let remaining = target.length;
    for (let i = 0; i <= Math.ceil(target.length / 6); i++) {
      generate.mockClear();
      at(-15000);
      expect(generate.mock.calls.length).toBe(Math.min(remaining, 6));
      remaining -= generate.mock.calls.length;
    }
    expect(remaining).toBe(0);
  } finally {
    layer.dispose();
    generate.mockRestore();
    geometry.dispose();
    material.dispose();
  }
});

it('keeps streamed grass correct with a mutable focus and skips stationary scans only after coverage', async () => {
  const scan = vi.spyOn(placement, 'groundCoverCellsAround');
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 600, cellsPerSide: 120 });
  world.heightfield.heights.fill(30);
  // No new cell enters the 90 m radius during the first 6 m, so refill depends on the copied position.
  const focus = { x: -308, z: 0, y: 35 };
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const part = [{ geometry, material }];
  const models = Promise.resolve(
    new Map([
      ['Grass_A', part],
      ['Bush_A', part],
    ]),
  );
  const layer = createGroundCoverLayer(world, () => models);
  const settings = getGraphicsSettings('medium');
  try {
    layer.setQuality(settings);
    layer.update(focus);
    await models;
    for (let i = 0; i < 12; i++) layer.update(focus);
    const stable = scan.mock.calls.length;
    const grass = layer.group.children[0] as InstancedMesh;
    const initialVersion = grass.instanceMatrix.version;
    expect(layer.instanceCount()).toBeGreaterThan(0);
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(stable);
    const shrubs = layer.group.children[1] as InstancedMesh;
    const version = shrubs.instanceMatrix.version;
    const camera = new PerspectiveCamera(55, 1.2, 0.1, 2000);
    camera.position.set(focus.x, focus.y, focus.z);
    layer.update(focus, camera);
    expect(shrubs.count).toBeGreaterThan(0);
    expect(grass.instanceMatrix.version).toBeGreaterThan(initialVersion);
    expect(shrubs.instanceMatrix.version).toBe(version);
    expect(layer.instanceCount()).toBe(grass.count + shrubs.count);
    camera.rotateY(Math.PI);
    layer.update(focus, camera);
    expect(shrubs.instanceMatrix.version).toBe(version);
    focus.x += 6;
    layer.update(focus);
    expect(shrubs.instanceMatrix.version).toBeGreaterThan(version);
    focus.x = 300;
    layer.update(focus);
    const first = layer.instanceCount();
    for (let i = 0; i < 20; i++) layer.update(focus);
    expect(layer.instanceCount()).toBeGreaterThan(first);
    const completed = scan.mock.calls.length;
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(completed);
    const settled = layer.instanceCount();
    focus.y = 300;
    layer.update(focus);
    expect(layer.instanceCount()).toBe(0);
    focus.y = 35;
    layer.update(focus);
    expect(layer.instanceCount()).toBe(settled);
    layer.setQuality(getGraphicsSettings('low', { vegetation: 'off' }));
    expect(layer.instanceCount()).toBe(0);
    layer.setQuality(settings);
    expect(layer.instanceCount()).toBe(settled);
  } finally {
    layer.dispose();
    scan.mockRestore();
    geometry.dispose();
    material.dispose();
  }
});

it('culls dense swards in reusable 3 by 3 batches with conservative animated bounds', async () => {
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 50 });
  world.heightfield.heights.fill(28);
  const geometry = new BoxGeometry(0.8, 1.25, 0.75);
  const material = new MeshBasicMaterial();
  const parts = [{ geometry, material }];
  const models = Promise.resolve(
    new Map(['Grass_A', 'Grass_B', 'Grass_C', 'Grass_D'].map((name) => [name, parts])),
  );
  const layer = createGroundCoverLayer(world, () => models);
  try {
    layer.setQuality(getGraphicsSettings('high'));
    await models;
    const batches = layer.group.children as InstancedMesh[];
    expect(batches).toHaveLength(4 * 9);
    const arrays = batches.map((mesh) => mesh.instanceMatrix.array);
    const matrix = new Matrix4();
    for (const x of [300, 313]) {
      for (let i = 0; i < 20; i++) layer.update({ x, y: 31, z: -270 });
      const active = batches.filter((mesh) => mesh.visible);
      expect(active.length).toBeGreaterThan(8);
      const roots = new Set<string>();
      let smallestMargin = Infinity;
      for (const mesh of active) {
        expect(mesh.frustumCulled).toBe(true);
        expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
        expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: mesh.count * 16 }]);
        const sphere = mesh.boundingSphere!;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          const plant = geometry.boundingSphere!.clone().applyMatrix4(matrix);
          const margin = sphere.radius - sphere.center.distanceTo(plant.center) - plant.radius;
          smallestMargin = Math.min(margin, smallestMargin);
          roots.add(matrix.elements[12] + ',' + matrix.elements[14]);
        }
      }
      expect(smallestMargin).toBeGreaterThanOrEqual(0.2019);
      expect(roots.size).toBe(layer.instanceCount());
      expect(roots.size).toBeGreaterThan(5000);
      expect(batches.every((mesh, i) => mesh.instanceMatrix.array === arrays[i])).toBe(true);
    }
  } finally {
    layer.dispose();
    geometry.dispose();
    material.dispose();
  }
});
