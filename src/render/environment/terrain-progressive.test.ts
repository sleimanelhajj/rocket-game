import { Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import { buildOverview } from './terrain-overview';
import { buildTerrainChunks } from './terrain-lod';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { TERRAIN_LOD_CONFIG as cfg } from '@/config/terrain-lod';
import { createTerrainLod } from './terrain-lod-mesh';
import { createTerrainGeometry } from './terrain-mesh';
import { createSmoothTerrainGeometry } from './terrain-material';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import type { TerrainRegion } from './terrain-smooth-geometry';
import type { Heightfield } from '@/sim/world/heightfield';

it('retains unmodified contact geometry when a remote sediment patch arrives', () => {
  const hf: Heightfield = {
    cellsPerSide: 100,
    verticesPerSide: 101,
    heights: new Float32Array(101 ** 2),
    halfExtentM: 500,
    cellSizeM: 10,
  };
  const masks = { verticesPerSide: 101, flow: hf.heights.slice(), deposit: hf.heights.slice() };
  const build = vi.fn((r: TerrainRegion, s: number, skirt: number, f: Heightfield) =>
    createSmoothTerrainGeometry(f, s, 0, TERRAIN_MATERIAL_CONFIG, r, skirt, masks),
  );
  const focus = { x: 0, y: 1, z: 0 };
  const lod = createTerrainLod(hf, 0, build, new MeshBasicMaterial(), cfg.levels.high, focus, cfg, true);
  expect(build).toHaveBeenCalledTimes(4);
  const before = (lod.group.children as Mesh[]).map((m) => m.geometry);
  masks.deposit[0] = 0.5;
  lod.refreshSurface();
  lod.update(focus, 8000);
  const after = (lod.group.children as Mesh[]).map((m) => m.geometry);
  expect(after.filter((g) => before.includes(g))).toHaveLength(4);
  expect(build).toHaveBeenCalledTimes(4);
  expect(after.map((g) => g.getAttribute('drainage').getY(0)).sort()).toEqual([0, 0, 0, 0.5]);
  lod.dispose();
});

it.each([false, true])(
  'fills from the pad out with one gap-free temporary overview (indexed %s)',
  (indexed) => {
    const hf: Heightfield = {
      cellsPerSide: 500,
      verticesPerSide: 501,
      heights: new Float32Array(501 ** 2),
      halfExtentM: 2500,
      cellSizeM: 10,
    };
    const build = (r: TerrainRegion, s: number, skirt: number, f: Heightfield) =>
      indexed
        ? createSmoothTerrainGeometry(f, s, 0, TERRAIN_MATERIAL_CONFIG, r, skirt)
        : createTerrainGeometry(f, ENVIRONMENT_CONFIG, s, r, skirt);
    const focus = { x: 0, y: 1, z: 0 };
    const lod = createTerrainLod(hf, 0, build, new MeshBasicMaterial(), cfg.levels.high, focus, cfg, true);
    const count = () => lod.group.children.length;
    expect(count()).toBeLessThan(20);
    const overview = lod.group.getObjectByName('terrain-overview') as Mesh;
    expect(overview.geometry.drawRange.count).toBe((101 - count()) * 5 * 5 * 6);
    const old = count();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      lod.update(focus, 8000);
      expect(count() - old).toBe(cfg.maxRebuildsPerFrame);
      const afterBatch = count();
      clock.mockReturnValueOnce(0).mockReturnValue(20);
      lod.update(focus, 8000);
      expect(count() - afterBatch).toBe(1);
    } finally {
      clock.mockRestore();
    }
    expect(overview.geometry.drawRange.count).toBe((101 - count()) * 5 * 5 * 6);
    for (let i = 0; i < 100; i++) lod.update(focus, 8000);
    expect(count()).toBe(100);
    expect(overview.parent).toBeNull();
    lod.setField({ ...hf, cellSizeM: 200, halfExtentM: 50000 });
    lod.update(focus, 8000);
    expect(count()).toBeLessThan(20);
    lod.setField(hf);
    lod.update(focus, 8000);
    expect(count()).toBe(100);
    lod.dispose();
  },
);

it('reduces streamed course submissions, preserving native contact geometry and the original pad grid', () => {
  const hf: Heightfield = {
    cellsPerSide: 100,
    verticesPerSide: 101,
    heights: new Float32Array(101 ** 2),
    halfExtentM: 500,
    cellSizeM: 10,
  };
  const contactVertices = new Uint8Array(hf.heights.length);
  contactVertices[3 * 101 + 3] = 1;
  const course = { ...hf, cellSizeM: 40, halfExtentM: 2000, contactVertices };
  const focus = { x: 0, y: 1, z: 0 };
  const build = (r: TerrainRegion, s: number, skirt: number, f: Heightfield) => {
    const g = createSmoothTerrainGeometry(f, s, 0, TERRAIN_MATERIAL_CONFIG, r, skirt);
    g.userData = { ...r, stride: s };
    return g;
  };
  const lod = createTerrainLod(hf, 0, build, new MeshBasicMaterial(), cfg.levels.low, focus, cfg, true);
  expect(lod.group.children).toHaveLength(4);
  lod.setField(course);
  for (let i = 0; i < 100; i++) lod.update(focus, 8000);
  const squares = (lod.group.children as Mesh[]).map((m) => m.geometry.userData);
  expect(squares).toHaveLength(25);
  expect(squares.every((s) => s.cells === 20)).toBe(true);
  expect(squares.find((s) => s.i0 === 0 && s.j0 === 0)?.stride).toBe(1);
  expect(squares.find((s) => s.i0 === 80 && s.j0 === 80)?.stride).toBeGreaterThan(1);
  expect(squares.find((s) => s.i0 === 40 && s.j0 === 40)?.stride).toBe(1);
  const direct = createTerrainLod(
    course,
    0,
    build,
    new MeshBasicMaterial(),
    cfg.levels.low,
    focus,
    cfg,
    true,
    true,
  );
  expect(direct.group.children).toHaveLength(0);
  for (let i = 0; i < 100; i++) direct.update(focus, 8000);
  expect((direct.group.children as Mesh[]).map((mesh) => mesh.geometry.userData)).toEqual(squares);
  direct.dispose();
  lod.setField(hf);
  lod.update(focus, 8000);
  expect(lod.group.children).toHaveLength(4);
  lod.dispose();
});

it('suppresses fully covered overview draws and can expose a single tile again', () => {
  const hf: Heightfield = {
    cellsPerSide: 100,
    verticesPerSide: 101,
    heights: new Float32Array(101 ** 2),
    halfExtentM: 2000,
    cellSizeM: 40,
  };
  const group = new Group();
  const material = new MeshBasicMaterial();
  const build = (r: TerrainRegion, s: number, skirt: number, f: Heightfield) =>
    createSmoothTerrainGeometry(f, s, 0, TERRAIN_MATERIAL_CONFIG, r, skirt);
  const view = buildOverview(hf, { x: 1970, y: 0, z: 0 }, 20, material, build, group);
  const overview = group.children[0] as Mesh;
  const chunks = buildTerrainChunks(hf, { ...cfg, chunkCells: 20, strides: [1, 2, 5, 10] }, 0);
  const loaded = chunks.map((chunk) => ({ chunk, mesh: overview }));
  view.reveal(loaded);
  expect(overview.visible).toBe(false);
  view.reveal(loaded.slice(1));
  expect(overview.visible).toBe(true);
  expect(overview.geometry.drawRange.count).toBe(10 * 10 * 6);
  view.dispose();
  material.dispose();
});
