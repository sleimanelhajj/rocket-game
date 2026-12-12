/**
 * Height/slope → texture layer weights. Spec: docs/specs/terrain-material.md §2.
 * Pure and CPU-side: the shader only mixes textures with these per-vertex weights.
 */
import type { TerrainMaterialConfig } from '@/config/terrain-material';

/** [sand, grass, rock, snow], each in [0,1], summing to 1. */
export type LayerWeights = readonly [number, number, number, number];

/** Erosion masks at a vertex, each in [0, 1] (terrain-erosion.md §6). */
export interface SurfaceMasks {
  readonly flow: number;
  readonly deposit: number;
}

/** Jitter units: metres of height shift and slope shift per unit of (jitter · edgeNoise). */
const JITTER_HEIGHT_M = 60;
const JITTER_SLOPE = 0.5;
/** Snow fades out over this slope band just below snowMaxSlope. */
const SNOW_SLOPE_FADE = 0.08;
/** Gully / scree rock fades in over this slope band above its minimum slope. */
const MASK_SLOPE_RAMP = 0.06;

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * @param heightAboveSeaM terrain height minus sea level
 * @param normalY y component of the unit surface normal (1 = flat)
 * @param jitter deterministic per-vertex value in [-1, 1] that breaks up straight boundaries
 * @param surface optional erosion masks: gully/scree rock and riverbed gravel (sand layer); snow is unchanged
 */
export function terrainLayerWeights(
  heightAboveSeaM: number,
  normalY: number,
  jitter: number,
  cfg: TerrainMaterialConfig,
  surface?: SurfaceMasks,
): LayerWeights {
  const j = Math.max(-1, Math.min(1, jitter)) * cfg.edgeNoise;
  const h = heightAboveSeaM + j * JITTER_HEIGHT_M;
  const slope = 1 - normalY + j * JITTER_SLOPE;

  const sand = 1 - smoothstep(cfg.sandMaxM, cfg.sandMaxM + cfg.sandBlendM, h);
  const snowRaw =
    smoothstep(cfg.snowStartM, cfg.snowFullM, h) *
    (1 - smoothstep(cfg.snowMaxSlope - SNOW_SLOPE_FADE, cfg.snowMaxSlope, slope));
  let rockRaw = Math.max(
    smoothstep(cfg.rockSlopeStart, cfg.rockSlopeFull, slope),
    smoothstep(cfg.rockHeightM - cfg.rockHeightBlendM, cfg.rockHeightM, h),
  );

  const snow = snowRaw * (1 - sand);
  let gravel = sand;
  if (surface) {
    const e = cfg.erosion;
    const gully = surface.flow * e.gullyRock * smoothstep(e.gullySlopeMin, e.gullySlopeMin + MASK_SLOPE_RAMP, slope);
    const scree = surface.deposit * e.screeRock * smoothstep(e.screeSlopeMin, e.screeSlopeMin + MASK_SLOPE_RAMP, slope);
    rockRaw = Math.min(1, rockRaw + gully + scree);
    const bed = smoothstep(e.riverbedFlowMin, 1, surface.flow) * surface.deposit * e.riverbedSand;
    gravel = sand + bed * (1 - sand - snow);
  }
  const rock = rockRaw * (1 - gravel - snow);
  const grass = Math.max(0, 1 - gravel - snow - rock);
  return [gravel, grass, rock, snow];
}

/** Deterministic hash of a grid vertex → [-1, 1] (for edge jitter; stable across rebuilds). */
export function vertexJitter(i: number, j: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}
