import { readFileSync } from 'node:fs';
import { createWorldFromHeightmap, parseHeightmapAsset, parseTerrainMasks, type HeightmapMeta } from '@/sim';
import { rockStrata, sandWetness, terrainDetail } from './terrain-detail';
import { triangleSample } from '@/sim/world/heightfield';
import { pebblePlacements } from './terrain-pebbles';

const heightfield = {
  halfExtentM: 20,
  cellsPerSide: 4,
  verticesPerSide: 5,
  cellSizeM: 10,
  heights: new Float32Array(25).fill(2),
};
const world = {
  heightfield,
  seaLevel: 0,
  masks: { verticesPerSide: 5, flow: new Float32Array(25).fill(1), deposit: new Float32Array(25) },
  launchPad: { x: 0, z: 0, flatRadiusM: 5, heightM: 2 },
};
const focus = { x: 0, y: 4, z: 0 };

it('populates the south-eastern riverbed on the authored island', () => {
  const base = 'public/assets/terrain/island-01.';
  const meta: HeightmapMeta = JSON.parse(readFileSync(base + 'json', 'utf8'));
  if (!meta.masks) throw Error('Missing erosion metadata');
  const field = parseHeightmapAsset(meta, Uint8Array.from(readFileSync(base + 'u16')).buffer);
  const masks = parseTerrainMasks(meta.masks, field.verticesPerSide, Uint8Array.from(readFileSync(base + 'masks.u8')).buffer);
  const site = createWorldFromHeightmap(meta, field, masks);
  const stones = pebblePlacements(site, { x: 1200, y: 33, z: 2100 }, terrainDetail('full').pebbleRadiusM);
  expect(stones.length).toBeGreaterThan(30);
});

it('fades wet sand to dry by two metres', () => {
  expect([-1, 0, 1, 2, 4].map((h) => sandWetness(h))).toEqual([1, 1, 0.5, 0, 0]);
});
it('uses continuous strata with seamless edges', () => {
  const a = rockStrata(0.12, 0.41);
  expect(a).toBeCloseTo(rockStrata(1.12, 0.41));
  expect(a).toBeCloseTo(rockStrata(0.12, 1.41));
  expect(a).not.toBeCloseTo(rockStrata(0.12, 0.46));
  expect(a).toBeGreaterThan(0);
  expect(a).toBeLessThan(1);
});
it('adds cliff and pebble costs only on High and Ultra', () => {
  expect(terrainDetail('lite')).toEqual({ pebbleRadiusM: 0, cliff: false });
  expect(terrainDetail('full')).toEqual({ pebbleRadiusM: 65, cliff: true });
  expect(terrainDetail('ultra')).toEqual({ pebbleRadiusM: 100, cliff: true });
});
it('keeps stones on triangles on both sides of the terrain diagonal', () => {
  const heights = new Float32Array([0, 8, 12, 0]);
  expect(triangleSample(heights, 0, 2, 0.5, 0.5)).toBe(0);
  expect(triangleSample(heights, 0, 2, 0.75, 0.25)).toBe(4);
  expect(triangleSample(heights, 0, 2, 0.25, 0.75)).toBe(6);
});
it('places reproducible dry riverbed stones outside the pad, only with sufficient flow', () => {
  const stones = pebblePlacements(world, focus, 15);
  expect(stones.length).toBeGreaterThan(10);
  expect(stones).toEqual(pebblePlacements(world, focus, 15));
  for (const p of stones) {
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(5);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(15);
    expect(p.y).toBeCloseTo(2);
    expect(p.scale).toBeGreaterThanOrEqual(0.04);
    expect(p.scale).toBeLessThanOrEqual(0.16);
  }
  expect(pebblePlacements({ ...world, masks: null }, focus, 15)).toHaveLength(0);
  expect(pebblePlacements({ ...world, seaLevel: 3 }, focus, 15)).toHaveLength(0);
  expect(
    pebblePlacements(
      { ...world, masks: { ...world.masks, flow: new Float32Array(25).fill(0.55) } },
      focus,
      15,
    ),
  ).toHaveLength(0);
});
