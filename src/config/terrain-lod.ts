/** Chunked terrain LOD. Spec: docs/specs/terrain-lod.md §3 — keep in sync. */
import type { TerrainDetail } from './graphics';

export interface TerrainLodLevel {
  /** Finest stride allowed (1 = full 10 m grid). */
  readonly finestStride: number;
  /** Target cell size = distance × errorRatio. */
  readonly errorRatio: number;
}

export interface TerrainLodConfig {
  readonly chunkCells: number;
  /** Ascending; each must divide chunkCells. */
  readonly strides: readonly number[];
  readonly skipBelowSeaM: number;
  readonly skirtMarginM: number;
  readonly hysteresis: number;
  readonly maxRebuildsPerFrame: number;
  /** Distance Run keeps the actual contact grid on every preset. */
  readonly distanceNearM: number;
  /** Margins beyond the far corner for loading and releasing course geometry. */
  readonly preloadM: number;
  readonly evictionM: number;
  readonly levels: Readonly<Record<TerrainDetail, TerrainLodLevel>>;
}

export const TERRAIN_LOD_CONFIG: TerrainLodConfig = Object.freeze({
  chunkCells: 50,
  strides: [1, 2, 5, 10, 25, 50],
  skipBelowSeaM: 2,
  skirtMarginM: 2,
  hysteresis: 0.15,
  maxRebuildsPerFrame: 6,
  distanceNearM: 1300,
  preloadM: 750,
  evictionM: 1500,
  levels: {
    low: { finestStride: 2, errorRatio: 0.05 },
    medium: { finestStride: 1, errorRatio: 0.03 },
    high: { finestStride: 1, errorRatio: 0.02 },
    ultra: { finestStride: 1, errorRatio: 0.012 },
  },
});
