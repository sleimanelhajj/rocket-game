import type { VegetationLevel } from './graphics';

/** Realistic vegetation: model nodes, detail levels, wind, ground cover. Spec: docs/specs/vegetation.md §4 — keep in sync. */

export type GroundCoverKind = 'grass' | 'bush';

export interface GroundCoverKindConfig {
  readonly kind: GroundCoverKind;
  readonly node: string;
  readonly spacingM: number;
  readonly density: number;
  readonly minScale: number;
  readonly maxScale: number;
  /** Max 1 − normalY. */
  readonly maxSlope: number;
}

export interface VegetationLevelSettings {
  /** Full tree within this distance of the focus, stand-in beyond. */
  readonly lodDistanceM: number;
  /** Ground-cover radius per kind (0 = off). */
  readonly radiusM: Readonly<Record<GroundCoverKind, number>>;
}

export interface WindConfig {
  /** Horizontal direction (normalised in the shader). */
  readonly dirX: number;
  readonly dirZ: number;
  /** rad/s of the main sway. */
  readonly omega: number;
  /** Tree sway amplitude at sway weight 1 (m). */
  readonly treeAmpM: number;
  readonly flutterAmpM: number;
  readonly grassAmpM: number;
  /** Phase change per metre of world x/z (neighbours out of phase). */
  readonly phasePerM: number;
}

export interface VegetationConfig {
  readonly modelUrl: string;
  readonly translucency: number;
  readonly wind: WindConfig;
  readonly groundCover: {
    readonly kinds: readonly GroundCoverKindConfig[];
    readonly cellM: number;
    readonly refreshMoveM: number;
    readonly padClearanceM: number;
    /** Fade (scale → 0) over this last fraction of the radius. */
    readonly fadeFraction: number;
    readonly maxFocusHeightM: number;
    readonly maxInstances: number;
  };
}

export const VEGETATION_CONFIG: VegetationConfig = Object.freeze({
  modelUrl: '/assets/models/vegetation-02.glb',
  translucency: 0.35,
  wind: { dirX: 0.8, dirZ: 0.6, omega: 0.9, treeAmpM: 0.35, flutterAmpM: 0.04, grassAmpM: 0.12, phasePerM: 0.07 },
  groundCover: {
    kinds: <readonly GroundCoverKindConfig[]>[
      { kind: 'grass', node: 'Grass_A', spacingM: 1.1, density: 0.85, minScale: 1.1, maxScale: 1.9, maxSlope: 0.35 },
      { kind: 'bush', node: 'Bush_A', spacingM: 8, density: 0.3, minScale: 0.6, maxScale: 1.7, maxSlope: 0.35 },
    ],
    cellM: 32,
    refreshMoveM: 6,
    padClearanceM: 10,
    fadeFraction: 0.3,
    maxFocusHeightM: 250,
    maxInstances: 24000,
  },
});

export const VEGETATION_LEVELS: Readonly<Record<VegetationLevel, VegetationLevelSettings>> = {
  off: { lodDistanceM: 0, radiusM: { grass: 0, bush: 0 } },
  low: { lodDistanceM: 40, radiusM: { grass: 38, bush: 55 } },
  medium: { lodDistanceM: 54, radiusM: { grass: 45, bush: 90 } },
  high: { lodDistanceM: 72, radiusM: { grass: 70, bush: 130 } },
  ultra: { lodDistanceM: 118, radiusM: { grass: 100, bush: 180 } },
};
