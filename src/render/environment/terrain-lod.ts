/**
 * Chunked terrain LOD — pure parts (no Three.js). Spec: docs/specs/terrain-lod.md §2.
 */
import type { TerrainLodConfig, TerrainLodLevel } from '@/config/terrain-lod';
import { heightAtVertex, type Heightfield } from '@/sim/world/heightfield';

export interface TerrainChunk {
  readonly ci: number;
  readonly cj: number;
  /** First grid cell of the chunk. */
  readonly i0: number;
  readonly j0: number;
  readonly cells: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Skirt depth that covers a crack to a neighbour at any stride. */
  readonly skirtM: number;
}

/** Worst |linear interpolation − samples| along one edge line, over every stride. */
function edgeDeviation(sample: (t: number) => number, cells: number, strides: readonly number[]): number {
  let worst = 0;
  for (const s of strides) {
    for (let t0 = 0; t0 < cells; t0 += s) {
      const a = sample(t0);
      const b = sample(t0 + s);
      for (let t = 1; t < s; t++) worst = Math.max(worst, Math.abs(sample(t0 + t) - (a + ((b - a) * t) / s)));
    }
  }
  return worst;
}

export function buildTerrainChunks(hf: Heightfield, cfg: TerrainLodConfig, seaLevelM: number): TerrainChunk[] {
  const n = cfg.chunkCells;
  if (hf.cellsPerSide % n !== 0) throw new Error(`chunkCells ${n} must divide ${hf.cellsPerSide}`);
  for (const s of cfg.strides) if (n % s !== 0) throw new Error(`stride ${s} must divide chunkCells ${n}`);
  const per = hf.cellsPerSide / n;
  const out: TerrainChunk[] = [];
  for (let cj = 0; cj < per; cj++) {
    for (let ci = 0; ci < per; ci++) {
      const i0 = ci * n;
      const j0 = cj * n;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let j = j0; j <= j0 + n; j++) {
        for (let i = i0; i <= i0 + n; i++) {
          const h = heightAtVertex(hf, i, j);
          if (h < minY) minY = h;
          if (h > maxY) maxY = h;
        }
      }
      if (maxY < seaLevelM - cfg.skipBelowSeaM) continue;
      const dev = Math.max(
        edgeDeviation((t) => heightAtVertex(hf, i0 + t, j0), n, cfg.strides),
        edgeDeviation((t) => heightAtVertex(hf, i0 + t, j0 + n), n, cfg.strides),
        edgeDeviation((t) => heightAtVertex(hf, i0, j0 + t), n, cfg.strides),
        edgeDeviation((t) => heightAtVertex(hf, i0 + n, j0 + t), n, cfg.strides),
      );
      const x0 = -hf.halfExtentM + i0 * hf.cellSizeM;
      const z0 = -hf.halfExtentM + j0 * hf.cellSizeM;
      const size = n * hf.cellSizeM;
      out.push({
        ci, cj, i0, j0, cells: n,
        minX: x0, maxX: x0 + size, minZ: z0, maxZ: z0 + size,
        minY, maxY,
        skirtM: 2 * dev + cfg.skirtMarginM,
      });
    }
  }
  return out;
}

/** 3D distance from a point to the chunk's bounding box (0 inside). */
export function distanceToChunk(c: TerrainChunk, x: number, y: number, z: number, scaleXZ = 1): number {
  const dx = Math.max(c.minX * scaleXZ - x, 0, x - c.maxX * scaleXZ);
  const dy = Math.max(c.minY - y, 0, y - c.maxY);
  const dz = Math.max(c.minZ * scaleXZ - z, 0, z - c.maxZ * scaleXZ);
  return Math.hypot(dx, dy, dz);
}

function strideFor(d: number, cellSizeM: number, strides: readonly number[], level: TerrainLodLevel): number {
  const target = Math.max(level.finestStride * cellSizeM, d * level.errorRatio);
  let best = strides.find((s) => s >= level.finestStride) ?? strides[strides.length - 1]!;
  for (const s of strides) if (s >= level.finestStride && s * cellSizeM <= target) best = s;
  return best;
}

/** Stride for a chunk at distance d; keeps `current` while it is valid somewhere in d·(1 ± hysteresis). */
export function chooseLodStride(
  d: number,
  cellSizeM: number,
  strides: readonly number[],
  level: TerrainLodLevel,
  current?: number,
  hysteresis = 0,
): number {
  const ideal = strideFor(d, cellSizeM, strides, level);
  if (current === undefined || current === ideal) return ideal;
  const lo = strideFor(d * (1 - hysteresis), cellSizeM, strides, level);
  const hi = strideFor(d * (1 + hysteresis), cellSizeM, strides, level);
  return current >= lo && current <= hi ? current : ideal;
}
