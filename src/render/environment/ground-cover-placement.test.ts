import { readFileSync } from 'node:fs';
import { VEGETATION_CONFIG } from '@/config/vegetation';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { sampleHeightBilinear } from '@/sim/world/heightfield';
import { parseHeightmapAsset, type HeightmapMeta } from '@/sim/world/heightmap-asset';
import { parseTerrainMasks } from '@/sim/world/terrain-masks';
import { terrainLayerWeights } from './terrain-layers';
import { surfaceNormalY } from './scatter-placement';
import { groundCoverCellsAround, groundCoverPlacements, type GroundCoverOptions } from './ground-cover-placement';

// Spec: docs/specs/vegetation.md §3.5 — on the shipped island.
const dir = 'public/assets/terrain/';
const meta = JSON.parse(readFileSync(dir + 'island-01.json', 'utf8')) as HeightmapMeta;
const bytes = readFileSync(dir + 'island-01.u16');
const hf = parseHeightmapAsset(meta, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const mb = readFileSync(dir + meta.masks!.file);
const masks = parseTerrainMasks(meta.masks!, hf.verticesPerSide, mb.buffer.slice(mb.byteOffset, mb.byteOffset + mb.byteLength));
const gc = VEGETATION_CONFIG.groundCover;
const opts = (x0: number, z0: number, size = 64): GroundCoverOptions => ({
  rect: { x0, z0, x1: x0 + size, z1: z0 + size },
  seaLevelM: meta.seaLevelM,
  launchPad: meta.launchPad,
  padClearanceM: gc.padClearanceM,
  kinds: gc.kinds,
  layers: TERRAIN_MATERIAL_CONFIG,
  masks,
});
// meadow south-west of the pad (southern plain)
const meadow = groundCoverPlacements(hf, opts(-400, 2400, 128));

describe('groundCoverPlacements', () => {
  it('roots ground cover on the selected Distance Run triangles', () => {
    const field = {
      halfExtentM: 100, cellSizeM: 200, cellsPerSide: 1, verticesPerSide: 2,
      heights: new Float32Array([20, 20, 20, 60]), interpolation: 'triangles' as const,
    };
    const plants = groundCoverPlacements(field, { ...opts(-10, -10, 20), masks: null });
    expect(plants.length).toBeGreaterThan(0);
    for (const p of plants) expect(p.y).toBeCloseTo(40 + 0.2 * Math.min(p.x, p.z), 6);
  });

  it('is deterministic and finds grass and bushes on a meadow', () => {
    expect(groundCoverPlacements(hf, opts(-400, 2400, 128))).toEqual(meadow);
    expect(meadow.filter((p) => p.kind === 'grass').length).toBeGreaterThan(500);
    expect(meadow.filter((p) => p.kind === 'bush').length).toBeGreaterThan(10);
  });

  it('places every instance inside its rect, on the ground, within its scale range', () => {
    for (const p of meadow) {
      expect(p.x).toBeGreaterThanOrEqual(-400);
      expect(p.x).toBeLessThan(-272);
      expect(p.z).toBeGreaterThanOrEqual(2400);
      expect(p.z).toBeLessThan(2528);
      expect(p.y).toBeCloseTo(sampleHeightBilinear(hf, p.x, p.z), 3);
      const k = gc.kinds.find((c) => c.kind === p.kind)!;
      expect(p.scale).toBeGreaterThanOrEqual(k.minScale);
      expect(p.scale).toBeLessThanOrEqual(k.maxScale);
    }
  });

  it('splits seamlessly: two half rects = the whole rect', () => {
    const a = groundCoverPlacements(hf, opts(-400, 2400, 64));
    const b = groundCoverPlacements(hf, { ...opts(-336, 2400, 64) });
    const whole = groundCoverPlacements(hf, { ...opts(-400, 2400, 64), rect: { x0: -400, z0: 2400, x1: -272, z1: 2464 } });
    expect(a.length + b.length).toBe(whole.length);
  });

  it('only grows where the ground is grass: never on water, rock, riverbeds or the pad', () => {
    const rects = [opts(-400, 2400, 128), opts(1200, 100, 256), opts(-200, -2300, 256), opts(-64, 2540, 128)];
    for (const o of rects) {
      for (const p of groundCoverPlacements(hf, o)) {
        const ny = surfaceNormalY(hf, p.x, p.z);
        const k = gc.kinds.find((c) => c.kind === p.kind)!;
        expect(1 - ny).toBeLessThanOrEqual(k.maxSlope + 1e-6);
        expect(p.y).toBeGreaterThan(meta.seaLevelM);
        const i = Math.round((p.x + hf.halfExtentM) / hf.cellSizeM);
        const j = Math.round((p.z + hf.halfExtentM) / hf.cellSizeM);
        const kk = j * hf.verticesPerSide + i;
        const w = terrainLayerWeights(p.y - meta.seaLevelM, ny, 0, TERRAIN_MATERIAL_CONFIG, { flow: masks.flow[kk]!, deposit: masks.deposit[kk]! });
        expect(w[1]).toBeGreaterThan(0);
        expect(Math.hypot(p.x - meta.launchPad.x, p.z - meta.launchPad.z)).toBeGreaterThanOrEqual(meta.launchPad.flatRadiusM + gc.padClearanceM);
      }
    }
  });
});

describe('groundCoverCellsAround', () => {
  it('returns the cells overlapping the radius, nearest first', () => {
    const cells = groundCoverCellsAround(10, 10, 50, 32);
    expect(cells[0]).toMatchObject({ ci: 0, cj: 0 });
    for (const c of cells) expect(c.d).toBeLessThanOrEqual(50);
    for (let k = 1; k < cells.length; k++) expect(cells[k]!.d).toBeGreaterThanOrEqual(cells[k - 1]!.d);
    expect(cells.length).toBeGreaterThan(9);
  });

  it('radius 0 → no cells', () => {
    expect(groundCoverCellsAround(0, 0, 0, 32)).toEqual([]);
  });
});
