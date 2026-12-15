import type { TerrainDetail } from './graphics';

/** Textured terrain tuning. Material pipeline and sources are documented in docs/geology-assets.md. */
export type TerrainLayer = 'sand' | 'grass' | 'rock' | 'snow';
/**
 * off = vertex palette · lite = scanned terrain · full = cliff strata, weather shadows
 * · ultra = full + close-range micro normals.
 */
export type DetailNormalMode = 'off' | 'lite' | 'full' | 'ultra';
export const TERRAIN_LAYERS: readonly TerrainLayer[] = ['sand', 'grass', 'rock', 'snow'];

export interface TerrainMaterialConfig {
  readonly sandMaxM: number;
  readonly sandBlendM: number;
  readonly snowStartM: number;
  readonly snowFullM: number;
  readonly snowMaxSlope: number;
  readonly rockSlopeStart: number;
  readonly rockSlopeFull: number;
  readonly rockHeightM: number;
  readonly rockHeightBlendM: number;
  readonly edgeNoise: number;
  readonly scanDirectory: string;
  readonly underwaterDarken: number;
  readonly normalFadeStartM: number;
  readonly normalFadeEndM: number;
  /** Detail-normal cost per player terrain option (GPU budget, terrain-material.md §2.8). */
  readonly detailNormals: Readonly<Record<TerrainDetail, DetailNormalMode>>;
  /** Micro octave (ultra): tile divisor, strength and fade-out distance. */
  readonly microNormal: {
    readonly tileDivisor: number;
    readonly strength: number;
    readonly fadeEndM: number;
  };
  /** Large-scale grass colour variation amount per terrain option (0 = off). */
  readonly grassVariation: Readonly<Record<TerrainDetail, number>>;
  readonly grassVariationScaleM: number;
  /** Linear RGB multiplier at full variation (drier, yellower patches). */
  readonly grassVariationTint: readonly [number, number, number];
  /** Second, rotated/rescaled texture sample blended by noise to hide repeats (rule 11). */
  readonly antiTiling: {
    readonly enabled: Readonly<Record<TerrainDetail, boolean>>;
    readonly rotationDeg: number;
    readonly scale: number;
    /** Offset of the second sample, in tiles. */
    readonly offset: readonly [number, number];
    /** Blend-noise wavelength, in tiles. */
    readonly noiseTiles: number;
    readonly blendLow: number;
    readonly blendHigh: number;
  };
  /** How erosion masks change the layers (terrain-erosion.md §6). Slopes are 1 − normalY. */
  readonly erosion: {
    readonly gullyRock: number;
    readonly gullySlopeMin: number;
    readonly riverbedSand: number;
    readonly riverbedFlowMin: number;
    readonly screeRock: number;
    readonly screeSlopeMin: number;
  };
}

export const TERRAIN_MATERIAL_CONFIG: TerrainMaterialConfig = Object.freeze({
  sandMaxM: 3,
  sandBlendM: 4,
  snowStartM: 710,
  snowFullM: 845,
  snowMaxSlope: 0.45,
  rockSlopeStart: 0.18,
  rockSlopeFull: 0.32,
  rockHeightM: 470,
  rockHeightBlendM: 168,
  edgeNoise: 0.08,
  scanDirectory: '/assets/textures/terrain/highlands/',
  underwaterDarken: 0.5,
  normalFadeStartM: 150,
  normalFadeEndM: 310,
  detailNormals: { low: 'off', medium: 'lite', high: 'full', ultra: 'ultra' } as const,
  microNormal: { tileDivisor: 4.5, strength: 0.55, fadeEndM: 120 },
  grassVariation: { low: 0, medium: 0.35, high: 0.5, ultra: 0.6 },
  grassVariationScaleM: 92,
  grassVariationTint: [1.65, 1.18, 0.82] as const,
  antiTiling: {
    enabled: { low: false, medium: true, high: true, ultra: true },
    rotationDeg: 37,
    scale: 0.81,
    offset: [0.31, 0.57] as const,
    noiseTiles: 2.3,
    blendLow: 0.3,
    blendHigh: 0.7,
  },
  erosion: {
    gullyRock: 0.6,
    gullySlopeMin: 0.08,
    riverbedSand: 0.7,
    riverbedFlowMin: 0.6,
    screeRock: 0.5,
    screeSlopeMin: 0.12,
  },
});

/** Terrain-material §2.12. Secondary texture is generated once on High and Ultra. */
export const SURFACE_DETAIL = {
  stoneRoughness: 0.82,
  wetSand: { dryAtM: 2, diffuse: 0.58, roughness: 0.48 },
  cliffs: { normalStrength: 1.65, texels: 256, widthM: 42, heightM: 18, contrast: 0.22 },
  pebbles: {
    radiusM: { off: 0, lite: 0, full: 65, ultra: 100 },
    maxCount: 1200,
    perCell: 12,
    minScale: 0.04,
    maxScale: 0.16,
    refreshM: 8,
    maxHeightM: 150,
  },
} as const;
