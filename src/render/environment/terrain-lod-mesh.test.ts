import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three/webgpu';
import { TERRAIN_LOD_CONFIG } from '@/config/terrain-lod';
import type { Heightfield } from '@/sim/world/heightfield';
import type { TerrainRegion } from './terrain-smooth-geometry';
import { createTerrainLod } from './terrain-lod-mesh';

const origin = { x: 0, y: 0, z: 0 };
const play: Heightfield = {
  cellsPerSide: 500,
  verticesPerSide: 501,
  cellSizeM: 10,
  halfExtentM: 2500,
  heights: new Float32Array(501 * 501),
};
const course = { ...play, cellSizeM: 200, halfExtentM: 50000, heights: play.heights.slice() };
const low = TERRAIN_LOD_CONFIG.levels.low;
function setup() {
  const build = vi.fn((region: TerrainRegion, stride: number, skirt: number, field: Heightfield) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3));
    g.userData = { field, region, stride, skirt };
    vi.spyOn(g, 'dispose');
    return g;
  });
  const material = new MeshBasicMaterial();
  const lod = createTerrainLod(play, 0, build, material, low, origin);
  const meshes = () => lod.group.children as Mesh[];
  const geometries = () => meshes().map((mesh) => mesh.geometry);
  return { lod, build, material, geometries };
}

it('retains the field maximum across mesh eviction and respects sea level and world switches', () => {
  const { lod } = setup();
  const heights = course.heights.slice();
  heights[1] = 813;
  lod.setField({ ...course, heights });
  expect(lod.maxHeightM).toBe(813);
  lod.update({ ...origin, y: 20000 }, 3600);
  expect(lod.group.children).toHaveLength(0);
  expect(lod.maxHeightM).toBe(813);
  lod.setField(play);
  expect(lod.maxHeightM).toBe(0);
  lod.setField({ ...course, heights: heights.slice().fill(-50) });
  expect(lod.maxHeightM).toBe(0);
  lod.dispose();
});

it('keeps the full contact mesh on Low, using the original Low strides again in Play', () => {
  const { lod, build, geometries } = setup();
  const original = geometries();
  expect(original).toHaveLength(100);
  expect(original.every((g) => g.userData.stride >= 2)).toBe(true);
  lod.setField(course);
  lod.update(origin, 3600);
  expect(lod.triangleCount()).toBe(4);
  expect(geometries().every((g) => g.userData.field === course && g.userData.stride === 1)).toBe(true);
  build.mockClear();
  lod.update({ ...origin, z: 1450 }, 3600);
  expect(build).not.toHaveBeenCalled();
  lod.update({ ...origin, z: 1600 }, 3600);
  expect(geometries().filter((g) => g.userData.stride === 2)).toHaveLength(2);
  lod.setField(play);
  lod.update(origin, 3600);
  expect(geometries().every((g) => original.includes(g))).toBe(true);
  lod.dispose();
});

it('streams a bounded region, preserves a buffer against thrashing and releases distant meshes', () => {
  const { lod, build, geometries } = setup();
  lod.setField(course);
  lod.update(origin, 3600);
  const pad = geometries();
  build.mockClear();
  // Nearest edge of the next row is 4,300 m away, within the preload band.
  lod.update({ ...origin, z: 5700 }, 3600);
  expect(geometries()).toHaveLength(4);
  expect(build.mock.calls.some(([region]) => region.j0 === 300)).toBe(true);
  expect(
    pad
      .filter((g) => g.userData.region.j0 === 200)
      .every((g) => vi.mocked(g.dispose).mock.calls.length === 1),
  ).toBe(true);
  const warm = geometries();
  lod.update({ ...origin, z: 5100 }, 3600);
  expect(geometries()).toEqual(warm);
  lod.update({ ...origin, z: 4800 }, 3600);
  expect(geometries()).toHaveLength(2);
  lod.update({ ...origin, y: 20000 }, 3600);
  expect(lod.triangleCount()).toBe(0);
  for (const g of warm) expect(g.dispose).toHaveBeenCalledOnce();
  lod.dispose();
});

it('finishes the frame-limited queue at a stationary focus and disposes both caches on a look change', () => {
  const { lod, build, geometries, material } = setup();
  const original = geometries();
  const disposed = vi.spyOn(material, 'dispose');
  lod.setField(course);
  lod.update(origin, 24500);
  expect(disposed).not.toHaveBeenCalled();
  lod.update({ ...origin, y: 50000 }, 24500);
  build.mockClear();
  lod.update(origin, 24500);
  expect(build.mock.calls.length).toBe(TERRAIN_LOD_CONFIG.maxRebuildsPerFrame);
  for (let i = 0; i < 16; i++) lod.update(origin, 24500);
  const loaded = geometries();
  expect(loaded.length).toBeGreaterThan(TERRAIN_LOD_CONFIG.maxRebuildsPerFrame);
  expect(loaded.length).toBeLessThan(original.length);
  build.mockClear();
  lod.update(origin, 24500);
  expect(build).not.toHaveBeenCalled();
  const next = new MeshBasicMaterial();
  const nextDisposed = vi.spyOn(next, 'dispose');
  lod.setLook(build, next, TERRAIN_LOD_CONFIG.levels.high);
  lod.update(origin, 24500);
  for (const g of [...original, ...loaded]) expect(g.dispose).toHaveBeenCalledOnce();
  expect(disposed).toHaveBeenCalledOnce();
  const last = geometries();
  expect(last.every((g) => g.userData.field === course)).toBe(true);
  lod.dispose();
  expect(nextDisposed).toHaveBeenCalledOnce();
  for (const g of last) expect(g.dispose).toHaveBeenCalledOnce();
});

it('preserves a distant road tile on Low without refining its neighbours', () => {
  const { lod, geometries } = setup();
  const field = { ...course, contactVertices: new Uint8Array(course.heights.length) };
  field.contactVertices[225 * course.verticesPerSide + 225] = 1;
  lod.setField(field);
  lod.update({ ...origin, y: 2100 }, 3600);
  const fine = geometries().filter((g) => g.userData.stride === 1);
  expect(fine).toHaveLength(1);
  expect(fine[0]!.userData.region).toMatchObject({ i0: 200, j0: 200 });
  expect(geometries().length).toBeGreaterThan(1);
  lod.dispose();
});
