import { vi } from 'vitest';
import { BufferGeometry, MeshBasicMaterial, InstancedMesh } from 'three/webgpu';
import { getGraphicsSettings } from '@/config/graphics';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createSandboxWorld } from '@/sim/world/sandbox-world';
import * as placement from './ground-cover-placement';
import { createGroundCoverLayer, groundCoverFade } from './ground-cover';

it('avoids height and cell queries in high flight and resumes over an elevated meadow', async () => {
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 600, cellsPerSide: 50, seaLevelM: 100 });
  world.heightfield.heights.fill(530);
  const ground = vi.spyOn(world, 'groundHeightAt');
  const scan = vi.spyOn(placement, 'groundCoverCellsAround');
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const parts = [{ geometry, material }];
  const models = Promise.resolve(new Map([['Grass_A', parts], ['Bush_A', parts]]));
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

it('fills the initial pad immediately but budgets every new cell after a long flight', async () => {
  const generate = vi.spyOn(placement, 'groundCoverPlacements').mockImplementation((_, { rect }) => [
    { kind: 'grass', x: rect.x0, z: rect.z0, y: 30, scale: 1, yawRad: 0, shade: 0 },
  ]);
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const part = [{ geometry, material }];
  const models = Promise.resolve(new Map([['Grass_A', part], ['Bush_A', part]]));
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 100000, cellsPerSide: 50 });
  world.heightfield.heights.fill(30);
  const layer = createGroundCoverLayer(world, () => models);
  const at = (z: number, y = 35) => layer.update({ x: 0, y, z });
  try {
    layer.setQuality(getGraphicsSettings('ultra'));
    at(52000);
    await models;
    expect(generate.mock.calls.length).toBe(placement.groundCoverCellsAround(0, 52000, 180, 32).length);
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
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 600, cellsPerSide: 120 });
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
    const grass = layer.group.children[0] as InstancedMesh;
    const initialVersion = grass.instanceMatrix.version;
    expect(layer.instanceCount()).toBeGreaterThan(0);
    layer.update(focus);
    expect(scan).toHaveBeenCalledOnce();
    focus.x += 6;
    layer.update(focus);
    expect(grass.instanceMatrix.version).toBeGreaterThan(initialVersion);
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
    layer.setQuality(getGraphicsSettings('low'));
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
