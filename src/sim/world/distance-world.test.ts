import { readFileSync } from 'node:fs';
import { civilianPlots, plotBuildings } from '@/config/civilian-sites';
import { SHIELD_RADIUS, ZONE_RADIUS, outerZone } from '@/config/finale';
import { parseHeightmapAsset, parseTerrainMasks, type HeightmapMeta } from './index';
import { createDistanceWorld } from './distance-world';
import { createIslandWorld, createWorldFromHeightmap } from './island-world';

it('preserves shoreline vertices and masks while sampling the visible triangles at the new scale', () => {
  const heights = new Float32Array([0, 10, 20, 5, 10, 15, 2, 12, 6]);
  const masks = { verticesPerSide: 3, flow: new Float32Array(9), deposit: new Float32Array(9) };
  const grid = { heights, cellsPerSide: 2, verticesPerSide: 3, halfExtentM: 10, cellSizeM: 10 };
  const pad = { x: 5, z: -7, heightM: 12, flatRadiusM: 2 };
  const base = createWorldFromHeightmap(
    {
      format: 'u16le',
      version: 1,
      verticesPerSide: 3,
      halfExtentM: 10,
      minHeightM: 0,
      maxHeightM: 20,
      seaLevelM: 4,
      launchPad: pad,
    },
    grid,
    masks,
  );
  const wide = createDistanceWorld(base);
  expect(wide.halfExtent).toBe(67.5);
  expect(wide.heightfield).toMatchObject({ cellSizeM: 67.5, halfExtentM: 67.5, verticesPerSide: 3 });
  expect(wide.heightfield.heights).toEqual(heights);
  expect(wide.masks).toBe(masks);
  expect(wide.launchPad).toEqual({ ...pad, x: 33.75, z: -47.25 });
  expect(wide.seaLevel).toBe(base.seaLevel);
  expect(grid.cellSizeM).toBe(10);
  expect(base.launchPad.x).toBe(5);
  expect(wide.groundHeightAt(-33.75, -33.75)).toBe(5);
  expect(base.groundHeightAt(-5, -5)).toBe(6.25);
  expect(wide.groundHeightAt(67.5, -67.5)).toBe(20);
  expect(wide.groundHeightAt(-4000, 400)).toBe(2);
});

it('uses the same scale and seed on the procedural fallback, preserving pad altitude', () => {
  const base = createIslandWorld();
  const wide = createDistanceWorld(base);
  expect(wide.source).toBe('procedural');
  expect(wide.halfExtent).toBe(base.halfExtent * 6.75);
  expect(wide.targets).toEqual([]);
  expect(wide.cities).toEqual([]);
  expect(wide.masks).toBeNull();
  expect(wide.seed).toBe(base.seed);
  expect(wide.groundHeightAt(wide.launchPad.x, wide.launchPad.z)).toBe(wide.launchPad.heightM);
  expect(wide.groundHeightAt(3240, -405)).toBeGreaterThan(base.seaLevel);
  expect(wide.heightfield.interpolation).toBe('triangles');
});

it('keeps all earlier objectives and the entire final zone outside the base shield on Island 01', () => {
  const read = (file: string) => readFileSync('public/assets/terrain/' + file);
  const bytes = (file: string) => new Uint8Array(read(file)).buffer;
  const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
  const world = createDistanceWorld(
    createWorldFromHeightmap(
      meta,
      parseHeightmapAsset(meta, bytes('island-01.u16')),
      parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes(meta.masks!.file)),
    ),
  );
  const base = world.targets!.at(-1)!;
  expect(base.id).toBe(30);
  for (const t of world.targets!.slice(0, -1)) {
    const dx = Math.max(0, Math.abs(t.x - base.x) - t.size[0] / 2);
    const dz = Math.max(0, Math.abs(t.z - base.z) - t.size[2] / 2);
    expect(Math.hypot(dx, dz), t.name).toBeGreaterThan(SHIELD_RADIUS);
  }
  const zone = outerZone(base, world.groundHeightAt);
  expect(zone.y).toBe(world.groundHeightAt(zone.x, zone.z));
  expect(Math.hypot(zone.x - base.x, zone.z - base.z) - ZONE_RADIUS).toBeGreaterThan(SHIELD_RADIUS);
  for (const lot of civilianPlots.flatMap(plotBuildings)) {
    expect(Math.hypot(lot.x - zone.x, lot.z - zone.z), lot.model).toBeGreaterThan(ZONE_RADIUS + 40);
  }
  let min = Infinity,
    max = -Infinity;
  for (let x = -ZONE_RADIUS; x <= ZONE_RADIUS; x += 10)
    for (let z = -ZONE_RADIUS; z <= ZONE_RADIUS; z += 10) {
      if (Math.hypot(x, z) > ZONE_RADIUS) continue;
      const y = world.groundHeightAt(zone.x + x, zone.z + z);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  expect(zone.y).toBeCloseTo(199.75, 1);
  expect(max - min).toBeGreaterThan(100);
  expect(min).toBeGreaterThan(world.seaLevel);
});
