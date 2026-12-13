import type { Heightfield } from '@/sim/world/heightfield';
import { TERRAIN_LOD_CONFIG, type TerrainLodConfig } from '@/config/terrain-lod';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { TERRAIN_PALETTE } from '../materials/palette';
import { buildTerrainChunks, chooseLodStride, distanceToChunk } from './terrain-lod';
import { buildSmoothTerrainGeometryData } from './terrain-smooth-geometry';
import { buildTerrainGeometryData } from './terrain-geometry';

function makeHf(cells: number, cellSizeM: number, f: (x: number, z: number) => number): Heightfield {
  const n = cells + 1;
  const half = (cells * cellSizeM) / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = f(-half + i * cellSizeM, -half + j * cellSizeM);
  return { cellsPerSide: cells, verticesPerSide: n, cellSizeM, halfExtentM: half, heights };
}
const cfg: TerrainLodConfig = { ...TERRAIN_LOD_CONFIG, chunkCells: 10, strides: [1, 2, 5, 10] };
// island: a cone in the middle of a 40-cell map, deep sea at the corners
const hf = makeHf(40, 10, (x, z) => 120 - Math.hypot(x, z) * 1.2);

describe('buildTerrainChunks', () => {
  const chunks = buildTerrainChunks(hf, cfg, 0);
  it('tiles the map and skips chunks entirely under the sea', () => {
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.length).toBeLessThan(16);
    for (const c of chunks) {
      expect(c.maxY).toBeGreaterThan(-cfg.skipBelowSeaM);
      expect(c.cells).toBe(10);
      expect(c.maxX - c.minX).toBeCloseTo(100);
    }
    // the four corner chunks are deep sea
    expect(chunks.some((c) => c.ci === 0 && c.cj === 0)).toBe(false);
  });
  it('makes skirts deep enough for any neighbour stride', () => {
    for (const c of chunks) expect(c.skirtM).toBeGreaterThanOrEqual(cfg.skirtMarginM);
    // a curved surface has interpolation error along the edges
    expect(Math.max(...chunks.map((c) => c.skirtM))).toBeGreaterThan(cfg.skirtMarginM);
  });
  it('measures distance to the box (0 inside)', () => {
    const c = chunks[0]!;
    expect(distanceToChunk(c, (c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2)).toBe(0);
    expect(distanceToChunk(c, c.maxX + 30, c.maxY + 40, c.minZ)).toBeCloseTo(50);
  });
  it('derives bounds and skirts from native Distance Run cells and heights', () => {
    const ridge = makeHf(10, 200, (x) => 260 - Math.abs(x) / 4);
    const c = buildTerrainChunks(ridge, cfg, 0)[0]!;
    expect(c).toMatchObject({ minX: -1000, maxX: 1000, minY: 10, maxY: 260, skirtM: 502 });
    expect(distanceToChunk(c, 1030, 300, 0)).toBeCloseTo(50);
  });
});

describe('chooseLodStride', () => {
  const strides = [1, 2, 5, 10, 25, 50];
  const level = { finestStride: 1, errorRatio: 0.02 };
  it('uses the finest stride nearby and coarser strides further away', () => {
    expect(chooseLodStride(0, 10, strides, level)).toBe(1);
    expect(chooseLodStride(900, 10, strides, level)).toBe(1);
    expect(chooseLodStride(1100, 10, strides, level)).toBe(2);
    expect(chooseLodStride(3000, 10, strides, level)).toBe(5);
    expect(chooseLodStride(1e6, 10, strides, level)).toBe(50);
  });
  it('never goes finer than finestStride', () => {
    expect(chooseLodStride(0, 10, strides, { finestStride: 2, errorRatio: 0.05 })).toBe(2);
  });
  it('keeps the current stride inside the hysteresis band', () => {
    expect(chooseLodStride(1050, 10, strides, level, 1, 0.15)).toBe(1);
    expect(chooseLodStride(950, 10, strides, level, 2, 0.15)).toBe(2);
    expect(chooseLodStride(2000, 10, strides, level, 1, 0.15)).toBe(2);
  });
});

describe('region builds with skirts', () => {
  const region = { i0: 10, j0: 20, cells: 10 };
  it('smooth builder: region vertices equal the full build, skirt sits skirtM lower', () => {
    const layers = TERRAIN_MATERIAL_CONFIG;
    const full = buildSmoothTerrainGeometryData(hf, { stride: 2, seaLevelM: 0, layers });
    const part = buildSmoothTerrainGeometryData(hf, { stride: 2, seaLevelM: 0, layers, region, skirtM: 7 });
    const nFull = 21;
    const n = 6;
    for (let vj = 0; vj < n; vj++) {
      for (let vi = 0; vi < n; vi++) {
        const k = vj * n + vi;
        const kf = (region.j0 / 2 + vj) * nFull + region.i0 / 2 + vi;
        for (let c = 0; c < 3; c++) {
          expect(part.positions[k * 3 + c]).toBeCloseTo(full.positions[kf * 3 + c]!, 5);
          expect(part.normals[k * 3 + c]).toBeCloseTo(full.normals[kf * 3 + c]!, 5);
        }
      }
    }
    expect(part.vertexCount).toBe(n * n + 4 * (n - 1));
    expect(part.triangleCount).toBe(5 * 5 * 2 + 4 * 5 * 2);
    // skirt vertices are 7 m below an edge vertex at the same x, z
    const top = new Map<string, number>();
    for (let k = 0; k < n * n; k++) top.set(`${part.positions[k * 3]},${part.positions[k * 3 + 2]}`, part.positions[k * 3 + 1]!);
    for (let k = n * n; k < part.vertexCount; k++) {
      const key = `${part.positions[k * 3]},${part.positions[k * 3 + 2]}`;
      if (top.has(key) && Math.abs(top.get(key)! - part.positions[k * 3 + 1]!) > 1e-3) {
        expect(top.get(key)! - part.positions[k * 3 + 1]!).toBeCloseTo(7, 4);
      }
    }
    expectSkirtsFaceOutward(part.positions, part.indices, 5 * 5 * 2, region, hf);
  });
  it('flat builder: region keeps the full build faces and adds outward skirts', () => {
    const opts = { stride: 2, seaLevelM: 0, style: ENVIRONMENT_CONFIG.style, palette: TERRAIN_PALETTE };
    const full = buildTerrainGeometryData(hf, opts);
    const part = buildTerrainGeometryData(hf, { ...opts, region, skirtM: 7 });
    expect(part.triangleCount).toBe(5 * 5 * 2 + 4 * 5 * 2);
    // first vertex of the region = full-build vertex of cell (i0/2, j0/2)
    const fullCell = ((region.j0 / 2) * 20 + region.i0 / 2) * 6;
    for (let c = 0; c < 3; c++) expect(part.positions[c]).toBeCloseTo(full.positions[fullCell * 3 + c]!, 5);
    const idx = Uint32Array.from({ length: part.vertexCount }, (_, k) => k);
    expectSkirtsFaceOutward(part.positions, idx, 5 * 5 * 2, region, hf);
  });
});

/** Triangles from `firstSkirtTri` on must have a horizontal normal pointing away from the region's centre. */
function expectSkirtsFaceOutward(
  pos: Float32Array,
  idx: Uint32Array,
  firstSkirtTri: number,
  region: { i0: number; j0: number; cells: number },
  field: Heightfield,
): void {
  const cx = -field.halfExtentM + (region.i0 + region.cells / 2) * field.cellSizeM;
  const cz = -field.halfExtentM + (region.j0 + region.cells / 2) * field.cellSizeM;
  const triCount = idx.length / 3;
  expect(triCount).toBeGreaterThan(firstSkirtTri);
  for (let t = firstSkirtTri; t < triCount; t++) {
    const p = [0, 1, 2].map((v) => {
      const k = idx[t * 3 + v]!;
      return [pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!] as const;
    });
    const u = [p[1]![0] - p[0]![0], p[1]![1] - p[0]![1], p[1]![2] - p[0]![2]];
    const v = [p[2]![0] - p[0]![0], p[2]![1] - p[0]![1], p[2]![2] - p[0]![2]];
    const nx = u[1]! * v[2]! - u[2]! * v[1]!;
    const nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const mx = (p[0]![0] + p[1]![0] + p[2]![0]) / 3 - cx;
    const mz = (p[0]![2] + p[1]![2] + p[2]![2]) / 3 - cz;
    expect(nx * mx + nz * mz).toBeGreaterThan(0);
  }
}
