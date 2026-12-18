import { readFileSync } from 'node:fs';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { SCATTER_CONFIG, SCATTER_LEVELS } from '@/config/scatter';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { sampleHeightBilinear } from '@/sim/world/heightfield';
import { parseHeightmapAsset, type HeightmapMeta } from '@/sim/world/heightmap-asset';
import { terrainLayerWeights } from './terrain-layers';
import {
  scatterFade,
  standDensity,
  scatterPlacements,
  scatterTileRect,
  scatterTilesAround,
  selectScatterAround,
  surfaceNormalY,
  type ScatterOptions,
  type ScatterRect,
} from './scatter-placement';

// The shipped Blender island (the game's real terrain).
const dir = 'public/assets/terrain/';
const meta = JSON.parse(readFileSync(dir + 'island-01.json', 'utf8')) as HeightmapMeta;
const bytes = readFileSync(dir + 'island-01.u16');
const hf = parseHeightmapAsset(meta, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const pad = { x: meta.launchPad.x, z: meta.launchPad.z, flatRadiusM: meta.launchPad.flatRadiusM };
// A 1 km × 1 km block of forest and foothills below the northern range (the full 10 km map is placed tile by tile at runtime).
const block: ScatterRect = { x0: -500, z0: -1800, x1: 500, z1: -800 };
const opts = (tierDensity: number, rect: ScatterRect = block): ScatterOptions => ({
  rect,
  seaLevelM: ENVIRONMENT_CONFIG.seaLevelM,
  launchPad: pad,
  kinds: SCATTER_CONFIG.kinds,
  padClearanceM: SCATTER_CONFIG.padClearanceM,
  tierDensity,
  layers: TERRAIN_MATERIAL_CONFIG,
  clump: { seed: SCATTER_CONFIG.clumpSeed, low: SCATTER_CONFIG.clumpLow, high: SCATTER_CONFIG.clumpHigh },
});
const maxDensity = Math.max(...Object.values(SCATTER_LEVELS).map((l) => l.density));
const high = scatterPlacements(hf, opts(maxDensity));
const kindCfg = (k: string) => SCATTER_CONFIG.kinds.find((c) => c.kind === k)!;

describe('scatterPlacements', () => {
  const ridge = {
    halfExtentM: 100, cellSizeM: 200, cellsPerSide: 1, verticesPerSide: 2,
    heights: new Float32Array([20, 20, 20, 60]), interpolation: 'triangles' as const,
  };
  it('measures the slope of each side of a Distance Run ridge', () => {
    // Each face rises 40 m over 200 m along one axis.
    const normalY = 1 / Math.hypot(1, 0.2);
    expect(surfaceNormalY(ridge, -50, 50)).toBeCloseTo(normalY, 8);
    expect(surfaceNormalY(ridge, 50, -50)).toBeCloseTo(normalY, 8);
  });
  it('keeps the selected face normal near a ridge instead of smoothing across its crest', () => {
    const asymmetric = { ...ridge, heights: new Float32Array([20, 20, 60, 20]) };
    expect(surfaceNormalY(asymmetric, 0.01, 0)).toBe(1);
    const steep = 1 / Math.hypot(1, 0.2, 0.2);
    expect(surfaceNormalY(asymmetric, 0, 0.01)).toBeCloseTo(steep, 8);
    expect(surfaceNormalY(asymmetric, 0, 0)).toBeCloseTo(steep, 8);
  });
  it('sinks scatter into the matching triangle on a Distance Run ridge', () => {
    const trees = scatterPlacements(ridge, opts(1, { x0: -100, x1: 100, z0: -100, z1: 100 }));
    expect(trees.length).toBeGreaterThan(0);
    for (const p of trees) {
      const ground = 40 + 0.2 * Math.min(p.x, p.z);
      expect(p.y).toBeCloseTo(ground - kindCfg(p.kind).sinkM * p.scale, 6);
    }
  });

  it('places trees and rocks on the island', () => {
    expect(high.filter((p) => p.kind === 'pine').length).toBeGreaterThan(100);
    expect(high.filter((p) => p.kind === 'broadleaf').length).toBeGreaterThan(30);
    expect(high.filter((p) => p.kind === 'rock').length).toBeGreaterThan(30);
  });
  it('is deterministic', () => {
    expect(scatterPlacements(hf, opts(maxDensity))).toEqual(high);
  });
  it('density 0 places nothing; a lower level places fewer', () => {
    expect(scatterPlacements(hf, opts(0))).toHaveLength(0);
    expect(scatterPlacements(hf, opts(SCATTER_LEVELS.off.density))).toHaveLength(0);
    expect(scatterPlacements(hf, opts(SCATTER_LEVELS.low.density)).length).toBeLessThan(high.length);
  });
  it('tiles partition the map: four quarter tiles give exactly the block', () => {
    const q = (x0: number, z0: number) => scatterPlacements(hf, opts(maxDensity, { x0, z0, x1: x0 + 500, z1: z0 + 500 }));
    const parts = [...q(-500, -1800), ...q(0, -1800), ...q(-500, -1300), ...q(0, -1300)];
    const key = (p: { kind: string; x: number; z: number }) => `${p.kind}${p.x},${p.z}`;
    expect(parts.map(key).sort()).toEqual(high.map(key).sort());
  });
  it('keeps clear of the launch pad, the sea and steep slopes', () => {
    const minR = pad.flatRadiusM + SCATTER_CONFIG.padClearanceM;
    for (const p of high) {
      const c = kindCfg(p.kind);
      const ground = sampleHeightBilinear(hf, p.x, p.z);
      expect(Math.hypot(p.x - pad.x, p.z - pad.z)).toBeGreaterThanOrEqual(minR);
      expect(ground).toBeGreaterThanOrEqual(c.minHeightM);
      expect(ground).toBeLessThanOrEqual(c.maxHeightM);
      expect(1 - surfaceNormalY(hf, p.x, p.z)).toBeLessThanOrEqual(c.maxSlope + 1e-9);
      expect(p.y).toBeCloseTo(ground - c.sinkM * p.scale, 6);
      expect(p.scale).toBeGreaterThanOrEqual(c.minScale);
      expect(p.scale).toBeLessThanOrEqual(c.maxScale);
    }
  });
  it('puts trees only on grass and rocks only on rock ground', () => {
    for (const p of high) {
      const h = sampleHeightBilinear(hf, p.x, p.z) - ENVIRONMENT_CONFIG.seaLevelM;
      const w = terrainLayerWeights(h, surfaceNormalY(hf, p.x, p.z), 0, TERRAIN_MATERIAL_CONFIG);
      expect(p.kind === 'rock' ? w[2] : w[1]).toBeGreaterThan(0);
    }
  });
});

describe('camera-centred selection (scatter.md §2.3)', () => {
  const tile = SCATTER_CONFIG.tileM;
  const focus = { x: 10, z: 1210 };
  it('lists tiles within the radius, nearest first', () => {
    const t = scatterTilesAround(focus.x, focus.z, 600, tile, hf.halfExtentM);
    expect(t[0]!.d).toBe(0);
    for (let k = 1; k < t.length; k++) expect(t[k]!.d).toBeGreaterThanOrEqual(t[k - 1]!.d);
    for (const e of t) expect(e.d).toBeLessThanOrEqual(600);
    const r = scatterTileRect(t[0]!.ti, t[0]!.tj, tile, hf.halfExtentM);
    expect(focus.x).toBeGreaterThanOrEqual(r.x0);
    expect(focus.x).toBeLessThan(r.x1);
  });
  it('fades as (near/d)² and stops at far', () => {
    expect(scatterFade(100, 300, 2000)).toBe(1);
    expect(scatterFade(600, 300, 2000)).toBeCloseTo(0.25);
    expect(scatterFade(2000, 300, 2000)).toBe(0);
  });
  it('thins progressively above the placement ceiling and excludes the spherical far boundary', () => {
    const point = { kind: 'rock' as const, x: 0, y: 20, z: 0, keep: 0.2, scale: 1, shade: 0, yawRad: 0 };
    const other = { ...point, x: 300, keep: 0 };
    const pick = (h: number) => selectScatterAround([[point, other]], 0, 0, 100, 500, 2, h);
    expect(pick(0)).toEqual([point, other]);
    expect(pick(200)).toEqual([point, other]);
    expect(pick(300)).toEqual([other]);
    expect(pick(400)).toEqual([]);
  });
  it('keeps full density near the focus and stays within every level budget', () => {
    for (const lv of ['medium', 'ultra'] as const) {
      const L = SCATTER_LEVELS[lv];
      const tiles = scatterTilesAround(focus.x, focus.z, L.farM, tile, hf.halfExtentM).map((t) =>
        scatterPlacements(hf, opts(L.density, scatterTileRect(t.ti, t.tj, tile, hf.halfExtentM))),
      );
      const all = tiles.flat();
      const picked = selectScatterAround(tiles, focus.x, focus.z, L.nearM, L.farM, L.maxInstances);
      expect(picked.length).toBeGreaterThan(500);
      expect(picked.length).toBeLessThanOrEqual(L.maxInstances);
      const near = (list: readonly { x: number; z: number }[]) =>
        list.filter((p) => Math.hypot(p.x - focus.x, p.z - focus.z) < L.nearM).length;
      expect(near(picked)).toBe(near(all));
      for (const p of picked) expect(Math.hypot(p.x - focus.x, p.z - focus.z)).toBeLessThan(L.farM);
    }
  });
  it('is deterministic for a focus', () => {
    const tiles = [scatterPlacements(hf, opts(1))];
    expect(selectScatterAround(tiles, 0, -1300, 200, 900, 300)).toEqual(selectScatterAround(tiles, 0, -1300, 200, 900, 300));
    expect(selectScatterAround(tiles, 0, -1300, 200, 900, 300)).toHaveLength(300);
  });
  it('matches the reference fade and stable nearest order without a length calculation per tree', () => {
    const x = 13;
    const z = -1195;
    const tree = (dx: number, dz: number, keep: number) => ({ ...high[0]!, x: x + dx, z: z + dz, keep });
    const candidates = [
      tree(0, 0, 0.99), tree(120, 160, 0.99), tree(-120, -160, 0.99), tree(0, 400, 0.25),
      tree(400, 0, 0.249), tree(0, 900, 0), ...high,
    ];
    const reference = candidates
      .map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) }))
      .filter(({ p, d }) => p.keep < scatterFade(d, 200, 900));
    const hypot = vi.spyOn(Math, 'hypot');
    try {
      const all = selectScatterAround([candidates], x, z, 200, 900, candidates.length);
      const capped = selectScatterAround([candidates], x, z, 200, 900, 300);
      expect(hypot.mock.calls.length).toBe(0);
      expect(all).toEqual(reference.map(({ p }) => p));
      expect(capped).toEqual(reference.sort((a, b) => a.d - b.d).slice(0, 300).map(({ p }) => p));
    } finally {
      hypot.mockRestore();
    }
  });
});

it('keeps the forest interior, open parcel and field boundaries distinct', () => {
  expect(standDensity(-155, 25717, 28, 0.01)).toBe(1);
  expect(standDensity(-48, 25787, 28, 0.01)).toBe(0);
  expect(standDensity(-48, 25787, 325, 0.1)).toBeGreaterThan(0);
});

it('fills mapped broadleaf stands at High density', () => {
  const trees = scatterPlacements(hf, { ...opts(1), countryside: true });
  expect(trees.filter(t => t.kind === 'broadleaf').length).toBeGreaterThan(1900);
});
