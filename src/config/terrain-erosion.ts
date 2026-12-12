import type { ErosionParams } from '@/sim/world/terrain-erosion';

/**
 * Erosion settings per authored map. Spec: docs/specs/terrain-erosion.md §4 — keep in sync.
 * Sea level and the protected launch pad come from the height map metadata.
 * No runtime imports: `scripts/erode-terrain.ts` loads this file with Node.
 */
export interface MapErosionConfig {
  readonly params: Omit<ErosionParams, 'seaLevelM' | 'protect'>;
  /** Protected radius = launch pad flatRadiusM + this. */
  readonly padMarginM: number;
  readonly padBlendM: number;
}

export const ISLAND_01_EROSION: MapErosionConfig = Object.freeze({
  params: {
    iterations: 60,
    streamK: 0.006,
    areaExponent: 0.5,
    talusSlope: 1.0,
    thermalPasses: 1,
    thermalRate: 0.5,
    minLandM: 1,
    fillEpsilonM: 0.001,
    flowFullAreaM2: 2_000_000,
    depositFullM: 3,
    alluvialFlowMin: 0.55,
    alluvialSlopeFlat: 0.03,
    alluvialSlopeSteep: 0.12,
    maskBlurPasses: 2,
  },
  padMarginM: 10,
  padBlendM: 220,
});
