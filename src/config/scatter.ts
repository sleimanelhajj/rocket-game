/** Trees and rocks scatter (models: vegetation.ts / vegetation-01.glb). Spec: docs/specs/scatter.md §3 — keep in sync. */
import type { VegetationLevel } from './graphics';

export type ScatterKind = 'pine' | 'broadleaf' | 'rock';
export const SCATTER_KINDS: readonly ScatterKind[] = ['pine', 'broadleaf', 'rock'];

export interface ScatterKindConfig {
  readonly kind: ScatterKind;
  /** Terrain-material layer whose weight scales the acceptance. */
  readonly layer: 'grass' | 'rock';
  readonly spacingM: number;
  readonly density: number;
  readonly minHeightM: number;
  readonly maxHeightM: number;
  /** Max 1 − normalY. */
  readonly maxSlope: number;
  readonly minScale: number;
  readonly maxScale: number;
  /** Sunk into the ground (× scale) so slopes don't show a gap. */
  readonly sinkM: number;
  /** Forest clumping: acceptance × smoothstep(clumpLow, clumpHigh, noise01) at this wavelength; 0 = uniform. */
  readonly clumpWavelengthM: number;
  /** Object name in the vegetation GLB (full model). */
  readonly node: string;
  /** Stand-in drawn beyond the detail distance (vegetation.md §3.1); none = always the full model. */
  readonly farNode?: string;
}

export interface ScatterTierSettings {
  readonly density: number;
  readonly castShadows: boolean;
  /** Full density within nearM of the focus, thinned by (nearM / d)² beyond, none past farM. */
  readonly nearM: number;
  readonly farM: number;
  /** Instance budget (nearest kept). */
  readonly maxInstances: number;
}

export interface ScatterConfig {
  readonly padClearanceM: number;
  readonly colorJitter: number;
  /** Scatter tile edge; tiles are placed lazily around the focus. */
  readonly tileM: number;
  /** Max tiles placed per frame after the first fill (≈ 1 ms each). */
  readonly tilesPerFrame: number;
  /** Re-select instances when the focus moved this far. */
  readonly refreshMoveM: number;
  readonly clumpSeed: number;
  readonly clumpLow: number;
  readonly clumpHigh: number;
  readonly kinds: readonly ScatterKindConfig[];
}

export const SCATTER_CONFIG: ScatterConfig = Object.freeze({
  padClearanceM: 25,
  colorJitter: 0.12,
  tileM: 250,
  tilesPerFrame: 4,
  refreshMoveM: 40,
  clumpSeed: 7331,
  clumpLow: 0.42,
  clumpHigh: 0.62,
  kinds: <readonly ScatterKindConfig[]>[
    { kind: 'pine', layer: 'grass', spacingM: 9, density: 0.45, minHeightM: 6, maxHeightM: 440, maxSlope: 0.22, minScale: 0.85, maxScale: 1.25, sinkM: 0.3, clumpWavelengthM: 260, node: 'Tree_Pine', farNode: 'Tree_Pine_Far' },
    { kind: 'broadleaf', layer: 'grass', spacingM: 12, density: 0.3, minHeightM: 4, maxHeightM: 260, maxSlope: 0.16, minScale: 0.85, maxScale: 1.2, sinkM: 0.3, clumpWavelengthM: 170, node: 'Tree_Broadleaf', farNode: 'Tree_Broadleaf_Far' },
    { kind: 'rock', layer: 'rock', spacingM: 14, density: 0.35, minHeightM: 3, maxHeightM: 640, maxSlope: 0.6, minScale: 0.6, maxScale: 2.2, sinkM: 0.4, clumpWavelengthM: 0, node: 'Rock_A' },
  ],
});

/** Keyed by the player's vegetation option (graphics.vegetation). */
export const SCATTER_LEVELS: Readonly<Record<VegetationLevel, ScatterTierSettings>> = {
  off: { density: 0, castShadows: false, nearM: 0, farM: 0, maxInstances: 0 },
  low: { density: 0.35, castShadows: false, nearM: 200, farM: 1200, maxInstances: 2000 },
  medium: { density: 0.6, castShadows: false, nearM: 250, farM: 1600, maxInstances: 3500 },
  high: { density: 1, castShadows: false, nearM: 300, farM: 2000, maxInstances: 5500 },
  ultra: { density: 1.5, castShadows: true, nearM: 320, farM: 2500, maxInstances: 8000 },
};
