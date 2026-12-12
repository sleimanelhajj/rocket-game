import type { ViewDistance } from './graphics';

/** Aerial haze + sun colour. Spec: docs/specs/atmosphere.md §3 — keep in sync. */
export interface AtmosphereConfig {
  /** Horizon colour (sRGB); also the background on every tier. */
  readonly hazeColor: number;
  readonly densityPerM: number;
  /** × densityPerM per view distance: softer, longer haze when you can see further. */
  readonly densityScale: Readonly<Record<ViewDistance, number>>;
  readonly scaleHeightM: number;
  readonly maxHaze: number;
  readonly fadeStartFraction: number;
  readonly sunGlow: number;
  readonly sunGlowExponent: number;
  readonly sunLowColor: number;
  readonly sunHighColor: number;
  readonly lowElevationDeg: number;
  readonly highElevationDeg: number;
}

export const ATMOSPHERE_CONFIG: AtmosphereConfig = Object.freeze({
  hazeColor: 0xb4cde4,
  densityPerM: 0.00009,
  densityScale: { near: 1, medium: 1, far: 1, max: 0.6 },
  scaleHeightM: 700,
  maxHaze: 0.92,
  fadeStartFraction: 0.8,
  sunGlow: 0.55,
  sunGlowExponent: 8,
  sunLowColor: 0xffa860,
  sunHighColor: 0xfff6ea,
  lowElevationDeg: 5,
  highElevationDeg: 65,
});
