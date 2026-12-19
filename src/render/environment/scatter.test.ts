import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
  MeshBasicMaterial,
  Scene,
  Vector3,
} from 'three/webgpu';
import { vi } from 'vitest';
import * as placement from './scatter-placement';
import { getGraphicsSettings } from '@/config/graphics';
import { SCATTER_CONFIG, SCATTER_LEVELS } from '@/config/scatter';
import { createIslandWorld } from '@/sim/world/island-world';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createScatterLayer } from './scatter';
import { setTreeStrikes } from './tree-strikes';
import { createSceneryImpact } from './scenery-impact';

it('shrinks the tile footprint, sleeps during high travel and budgets every tile on a distant return', async () => {
  const world = createIslandWorld({
    ...ENVIRONMENT_CONFIG,
    halfExtentM: 10000,
    cellsPerSide: 50,
    seaLevelM: 30,
  });
  const focus = { x: -6000, z: 0, y: 60 };
  const scan = vi.spyOn(placement, 'scatterTilesAround');
  const generate = vi
    .spyOn(placement, 'scatterPlacements')
    .mockImplementation((_, { rect }) => [
      { kind: 'rock', x: rect!.x0 + 125, y: 35, z: rect!.z0 + 125, scale: 1, yawRad: 0, shade: 0, keep: 0 },
    ]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const material = new MeshBasicMaterial();
  const models = Promise.resolve(new Map([['Rock_A', [{ geometry, material }]]]));
  const cfg = { ...SCATTER_CONFIG, kinds: SCATTER_CONFIG.kinds.filter((k) => k.kind === 'rock') };
  const layer = createScatterLayer(world, focus, () => models, cfg);
  const ceiling = world.seaLevel + cfg.kinds[0]!.maxHeightM;
  const far = SCATTER_LEVELS.high.farM;
  try {
    layer.setQuality(getGraphicsSettings('high'));
    await models;
    expect(generate).toHaveBeenCalledTimes(cfg.tilesPerFrame);
    expect(layer.instanceCount()).toBeGreaterThan(0);
    // A detailed library can arrive before the preview has settled. The
    // existing roots stay in place, and only the next four tiles are new.
    const previewRects = generate.mock.calls.map(([, o]) => o.rect);
    generate.mockClear();
    layer.replaceModels(await models);
    expect(generate).toHaveBeenCalledTimes(cfg.tilesPerFrame);
    for (const [, o] of generate.mock.calls) expect(previewRects).not.toContainEqual(o.rect);
    for (let i = 0; i < 80; i++) layer.update(focus);
    const rock = layer.group.children[0] as InstancedMesh;
    const initial = layer.instanceCount();
    expect(initial).toBeGreaterThan(0);
    expect(rock.count).toBe(initial);
    focus.y = ceiling + far * 0.8;
    layer.update(focus);
    expect(scan.mock.lastCall?.[2]).toBeCloseTo(far * 0.6);
    expect(layer.instanceCount()).toBeLessThan(initial);
    const version = rock.instanceMatrix.version;
    scan.mockClear();
    generate.mockClear();
    focus.y = ceiling + far;
    layer.update(focus);
    expect(layer.group.visible).toBe(false);
    expect(layer.instanceCount()).toBe(0);
    for (let i = 0; i < 600; i++) {
      focus.x += 20;
      layer.update(focus);
    }
    expect(rock.instanceMatrix.version).toBe(version);
    layer.setQuality(getGraphicsSettings('medium'));
    layer.setWorld(world, focus);
    layer.update(focus);
    layer.setQuality(getGraphicsSettings('high'));
    expect(scan).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    // All four tiles in the first small slice fit in a single frame.
    focus.y = ceiling + far - 1;
    layer.update(focus);
    expect(generate).toHaveBeenCalledTimes(cfg.tilesPerFrame);
    focus.y = 60;
    for (let i = 0; i < 80; i++) {
      generate.mockClear();
      layer.update(focus);
      expect(generate.mock.calls.length).toBeLessThanOrEqual(cfg.tilesPerFrame);
      if (i === 0) expect(generate).toHaveBeenCalledTimes(cfg.tilesPerFrame);
    }
    expect(layer.group.visible).toBe(true);
    expect(layer.instanceCount()).toBe(initial);
    expect((layer.group.children[0] as InstancedMesh).count).toBe(initial);
    scan.mockClear();
    layer.update(focus);
    expect(scan).not.toHaveBeenCalled();
  } finally {
    layer.dispose();
    geometry.dispose();
    material.dispose();
    generate.mockRestore();
    scan.mockRestore();
  }
});

it('skips missing outer tiles only when their nearest possible roots cannot displace the budget', async () => {
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 3500, cellsPerSide: 50 });
  const focus = { x: 0, y: 31, z: 0 };
  const generate = vi.spyOn(placement, 'scatterPlacements').mockImplementation((_, { rect }) =>
    Array.from({ length: SCATTER_LEVELS.low.maxInstances / 4 }, (_, i) => ({
      kind: 'rock' as const,
      x: rect!.x0 + 114 + (i % 22),
      y: 30,
      z: rect!.z0 + 114 + Math.floor(i / 22),
      scale: 1,
      shade: 0,
      keep: 0,
      yawRad: 0,
    })),
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const material = new MeshBasicMaterial();
  const models = Promise.resolve(new Map([['Rock_A', [{ geometry, material }]]]));
  const layer = createScatterLayer(world, focus, () => models, {
    ...SCATTER_CONFIG,
    kinds: SCATTER_CONFIG.kinds.filter((k) => k.kind === 'rock'),
  });
  try {
    // Exercise the default Low vegetation budget.
    layer.setQuality(getGraphicsSettings('low'));
    await models;
    layer.update(focus);
    expect(layer.instanceCount()).toBe(SCATTER_LEVELS.low.maxInstances);
    expect(generate).toHaveBeenCalledTimes(4);
    const rock = layer.group.children[0] as InstancedMesh;
    const camera = new PerspectiveCamera(65, 1.78, 0.1, 3500);
    camera.position.set(0, 31, 400);
    const versions = [rock.instanceMatrix.version, rock.instanceColor!.version];
    const bounds = vi.spyOn(rock, 'computeBoundingSphere');
    for (let i = 0; i < 10; i++) {
      camera.position.x += 5;
      layer.update(focus, camera);
    }
    expect(rock.count).toBe(SCATTER_LEVELS.low.maxInstances);
    expect([rock.instanceMatrix.version, rock.instanceColor!.version]).toEqual(versions);
    expect(bounds).not.toHaveBeenCalled();
    camera.rotateY(Math.PI);
    layer.update(focus, camera);
    expect(rock.visible).toBe(false);
    camera.rotateY(Math.PI);
    layer.update(focus, camera);
    expect(rock.count).toBe(SCATTER_LEVELS.low.maxInstances);
    expect(rock.visible).toBe(true);
    expect(bounds).toHaveBeenCalledOnce();
    layer.update({ ...focus, x: 250 });
    expect(generate.mock.calls.length).toBeGreaterThan(4);
    expect(layer.instanceCount()).toBe(SCATTER_LEVELS.low.maxInstances);
  } finally {
    layer.dispose();
    geometry.dispose();
    material.dispose();
    generate.mockRestore();
  }
});

it('refills cullable near batches with wind margin after vertical movement without losing trees', async () => {
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 250, cellsPerSide: 50 });
  world.heightfield.heights.fill(30);
  const focus = { x: 0, z: 0, y: 31 };
  const near = new MeshBasicMaterial();
  const far = new MeshBasicMaterial();
  const alternate = new MeshBasicMaterial();
  const alternateFar = new MeshBasicMaterial();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const models = Promise.resolve(
    new Map([
      ['Tree_Pine', [{ geometry, material: near }]],
      ['Tree_Pine_Far', [{ geometry, material: far }]],
      ['Tree_Pine_B', [{ geometry, material: alternate }]],
      ['Tree_Pine_B_Far', [{ geometry, material: alternateFar }]],
    ]),
  );
  const cfg = { ...SCATTER_CONFIG, kinds: SCATTER_CONFIG.kinds.filter((k) => k.kind === 'pine') };
  const layer = createScatterLayer(world, focus, () => models, cfg);
  layer.setQuality(getGraphicsSettings('ultra'));
  await models;
  const visible = () =>
    layer.group.children.filter(
      (m): m is InstancedMesh => m instanceof InstancedMesh && m.visible && m.count > 0,
    );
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
  const scene = new Scene();
  scene.add(layer.group);
  const root = new Matrix4();
  full()[0]!.getMatrixAt(0, root);
  const at = new Vector3().setFromMatrixPosition(root);
  const pose = () => {
    const m = new Matrix4();
    for (const mesh of visible()) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        if (new Vector3().setFromMatrixPosition(m).equals(at)) return m;
      }
    }
    throw new Error('Missing tree');
  };
  const impact = createSceneryImpact(scene);
  impact.start(at, 10, 1);
  impact.update(4);
  const fallen = pose();
  expect(fallen).not.toEqual(root);
  layer.update({ ...focus, y: 500 });
  expect(pose()).toEqual(fallen);
  impact.reset();
  expect(pose()).toEqual(root);
  setTreeStrikes(scene, [{ x: at.x, y: at.y, z: at.z, radius: 10, power: 1 }]);
  expect(pose()).toEqual(fallen);
  expect(full()).toHaveLength(0);
  expect(new Set(visible().map((m) => m.material))).toEqual(new Set([far, alternateFar]));
  expect(treeCount()).toBe(count);
  layer.update(focus);
  expect(full().length).toBeGreaterThan(1);
  expect(pose()).toEqual(fallen);
  setTreeStrikes(scene, []);
  expect(pose()).toEqual(root);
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
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 3500, cellsPerSide: 50 });
  const focus = { x: -2500, z: 0, y: 10 };
  const models = Promise.resolve(new Map());
  const layer = createScatterLayer(world, focus, () => models, { ...SCATTER_CONFIG, kinds: [] });
  try {
    layer.setQuality(getGraphicsSettings('medium'));
    await models;
    expect(scan).toHaveBeenCalledOnce();
    for (let i = 0; i < 80; i++) layer.update(focus);
    scan.mockClear();
    focus.y += 10;
    layer.update(focus);
    expect(scan).not.toHaveBeenCalled();
    focus.y += 30;
    layer.update(focus);
    expect(scan).toHaveBeenCalledOnce();
    focus.x = 2500;
    layer.update(focus);
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 80; i++) layer.update(focus);
    const settled = scan.mock.calls.length;
    expect(settled).toBeGreaterThan(10);
    expect(settled).toBeLessThan(83);
    layer.update(focus);
    expect(scan).toHaveBeenCalledTimes(settled);
    layer.setQuality(getGraphicsSettings('high'));
    expect(scan).toHaveBeenCalledTimes(settled + 1);
  } finally {
    layer.dispose();
    scan.mockRestore();
  }
});
