/** Ocean look. Spec: docs/specs/ocean.md §3 — keep in sync. */
import type { WaterDetail } from './graphics';

export interface OceanWave {
  /** Travel direction, degrees from +X towards +Z. */
  readonly dirDeg: number;
  readonly wavelengthM: number;
  readonly amplitudeM: number;
}

/** Noise "chop" octave added to the wave slope (breaks up the regular swell). */
export interface OceanChop {
  readonly scaleM: number;
  /** Slope amplitude. */
  readonly strength: number;
  /** Noise scroll in its 3rd dimension (1/s). */
  readonly speed: number;
}

export interface OceanTierSettings {
  /** First N waves of `waves` are used; 0 = flat. */
  readonly waveCount: number;
  /** First N entries of `chop`. */
  readonly chopOctaves: number;
  readonly foam: boolean;
  /** × foamDepthM (wider shore band). */
  readonly foamWidth: number;
  /** Water roughness; lower = tighter, brighter sun glitter. */
  readonly roughness: number;
}

export interface OceanConfig {
  readonly shallowColor: number;
  readonly midColor: number;
  readonly deepColor: number;
  readonly midAtM: number;
  readonly deepAtM: number;
  readonly waves: readonly OceanWave[];
  readonly chop: readonly OceanChop[];
  readonly gravityMps2: number;
  readonly fadeStartM: number;
  readonly fadeEndM: number;
  readonly farSlopeKeep: number;
  readonly foamDepthM: number;
  readonly foamBandsPerM: number;
  readonly foamSpeed: number;
  readonly foamNoiseScale: number;
  readonly foamStrength: number;
  readonly foamRoughness: number;
  readonly fresnelF0: number;
  readonly skyReflection: number;
}

export const OCEAN_CONFIG: OceanConfig = Object.freeze({
  shallowColor: 0x79ad91,
  midColor: 0x266d72,
  deepColor: 0x153e51,
  midAtM: 4,
  deepAtM: 26,
  waves: [
    { dirDeg: 30, wavelengthM: 62, amplitudeM: 0.22 },
    { dirDeg: 78, wavelengthM: 31, amplitudeM: 0.15 },
    { dirDeg: 345, wavelengthM: 17, amplitudeM: 0.12 },
    { dirDeg: 122, wavelengthM: 9, amplitudeM: 0.06 },
    { dirDeg: 205, wavelengthM: 5.3, amplitudeM: 0.035 },
    { dirDeg: 58, wavelengthM: 3.1, amplitudeM: 0.02 },
    { dirDeg: 162, wavelengthM: 1.9, amplitudeM: 0.011 },
  ],
  chop: [
    { scaleM: 11, strength: 0.07, speed: 0.35 },
    { scaleM: 3.5, strength: 0.05, speed: 0.6 },
    { scaleM: 1.3, strength: 0.035, speed: 0.9 },
  ],
  gravityMps2: 9.81,
  fadeStartM: 250,
  fadeEndM: 1600,
  farSlopeKeep: 0.25,
  foamDepthM: 0.72,
  foamBandsPerM: 0.9,
  foamSpeed: 1.6,
  foamNoiseScale: 0.07,
  foamStrength: 0.64,
  foamRoughness: 0.7,
  fresnelF0: 0.02,
  skyReflection: 0.85,
});

/** Keyed by the player's water option (graphics.waterDetail); 'simple' = flat colour material. */
export function surfProfile(detail: WaterDetail, cfg = OCEAN_CONFIG) {
  const rich = detail === 'high' || detail === 'ultra';
  return { outer: rich ? 0.35 : 0, shelfM: cfg.midAtM * (rich ? 1.25 : 1) };
}

export const OCEAN_DETAIL: Readonly<Record<WaterDetail, OceanTierSettings>> = {
  simple: { waveCount: 0, chopOctaves: 0, foam: false, foamWidth: 1, roughness: 0.07 },
  medium: { waveCount: 4, chopOctaves: 1, foam: true, foamWidth: 1, roughness: 0.07 },
  high: { waveCount: 6, chopOctaves: 2, foam: true, foamWidth: 1.3, roughness: 0.07 },
  ultra: { waveCount: 7, chopOctaves: 3, foam: true, foamWidth: 1.6, roughness: 0.035 },
};
