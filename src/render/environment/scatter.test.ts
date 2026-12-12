import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshBasicMaterial } from 'three/webgpu';
import { vi } from 'vitest';
import * as placement from './scatter-placement';
import { getGraphicsSettings } from '@/config/graphics';
import { SCATTER_CONFIG } from '@/config/scatter';
import { createSandboxWorld } from '@/sim/world/sandbox-world';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createScatterLayer } from './scatter';

it('refills cullable near batches with wind margin after vertical movement without losing trees', async () => {
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 250, cellsPerSide: 50 });
  world.heightfield.heights.fill(30);
  const focus = { x: 0, z: 0, y: 31 };
  const near = new MeshBasicMaterial();
  const far = new MeshBasicMaterial();
  const alternate = new MeshBasicMaterial();
  const alternateFar = new MeshBasicMaterial();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const models = Promise.resolve(new Map([
    ['Tree_Pine', [{ geometry, material: near }]],
    ['Tree_Pine_Far', [{ geometry, material: far }]],
    ['Tree_Pine_B', [{ geometry, material: alternate }]],
    ['Tree_Pine_B_Far', [{ geometry, material: alternateFar }]],
  ]));
  const cfg = { ...SCATTER_CONFIG, kinds: SCATTER_CONFIG.kinds.filter((k) => k.kind === 'pine') };
  const layer = createScatterLayer(world, focus, () => models, cfg);
  layer.setQuality(getGraphicsSettings('ultra'));
  await models;
  const visible = () => layer.group.children.filter((m): m is InstancedMesh =>
    m instanceof InstancedMesh && m.visible && m.count > 0);
  const treeCount = () => visible().reduce((n, m) => n + m.count, 0);
  const full = () => visible().filter((m) => m.material === near);
  const count = layer.instanceCount();
  expect(full().length).toBeGreaterThan(1);
  expect(visible().some((m) => m.material === alternate)).toBe(true);
  expect(full().length).toBeLessThanOrEqual(16);
  expect(treeCount()).toBe(count);
  for (const mesh of full()) {
    expect(mesh.frustumCulled && mesh.castShadow).toBe(true);
    const padded = mesh.boundingSphere?.radius ?? 0;
    mesh.computeBoundingSphere();
    expect(padded - (mesh.boundingSphere?.radius ?? 0)).toBeCloseTo(0.5125);
  }
  layer.update({ ...focus, y: 500 });
  expect(full()).toHaveLength(0);
  expect(new Set(visible().map((m) => m.material))).toEqual(new Set([far, alternateFar]));
  expect(treeCount()).toBe(count);
  layer.update(focus);
  expect(full().length).toBeGreaterThan(1);
  expect(treeCount()).toBe(count);
  layer.setQuality(getGraphicsSettings('high'));
  expect(visible().some((m) => m.castShadow)).toBe(true);
  layer.setQuality(getGraphicsSettings('medium'));
  expect(visible().some((m) => m.castShadow)).toBe(false);
  layer.dispose();
  geometry.dispose();
  near.dispose();
  far.dispose();
  alternate.dispose();
  alternateFar.dispose();
});

it('skips completed scans but continues streaming at a stationary point after a jump', async () => {
  const scan = vi.spyOn(placement, 'scatterTilesAround');
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 3500, cellsPerSide: 50 });
  const focus = { x: -2500, z: 0, y: 10 };
  const models = Promise.resolve(new Map());
  const layer = createScatterLayer(world, focus, () => models, { ...SCATTER_CONFIG, kinds: [] });
  try {
    layer.setQuality(getGraphicsSettings('medium'));
    await models;
    expect(scan).toHaveBeenCalledOnce();
    focus.y += 10;
    layer.update(focus);
    expect(scan).toHaveBeenCalledOnce();
    focus.y += 30;
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(2);
    focus.x = 2500;
    layer.update(focus);
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(4);
    for (let i = 0; i < 80; i++) layer.update(focus);
    const settled = scan.mock.calls.length;
    expect(settled).toBeGreaterThan(10);
    expect(settled).toBeLessThan(84);
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(settled);
    layer.setQuality(getGraphicsSettings('high'));
    expect(scan).toHaveBeenCalledTimes(settled + 1);
  } finally {
    layer.dispose();
    scan.mockRestore();
  }
});
