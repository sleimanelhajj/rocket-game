/**
 * Sun colour + aerial haze (pure CPU mirrors of the TSL fog). Spec: docs/specs/atmosphere.md §2.
 */
import type { ViewDistance } from '@/config/graphics';
import type { AtmosphereConfig } from '@/config/atmosphere';

export function atmosphereDetail(distance: ViewDistance) {
  return { valley: distance !== 'near', glare: distance === 'far' || distance === 'max' };
}

export type Rgb = readonly [number, number, number];

const hexToRgb = (hex: number): Rgb => [
  ((hex >> 16) & 0xff) / 255,
  ((hex >> 8) & 0xff) / 255,
  (hex & 0xff) / 255,
];

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** sRGB sun colour (0…1) for a sun elevation; warm near the horizon, near-white high up. */
export function sunColorForElevation(elevationDeg: number, cfg: AtmosphereConfig): Rgb {
  const t = Math.min(
    1,
    Math.max(0, (elevationDeg - cfg.lowElevationDeg) / (cfg.highElevationDeg - cfg.lowElevationDeg)),
  );
  const lo = hexToRgb(cfg.sunLowColor);
  const hi = hexToRgb(cfg.sunHighColor);
  return [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t];
}

/** Haze amount in [0, 1] between the camera and a point `distanceM` away. */
export function hazeFactor(
  distanceM: number,
  cameraHeightM: number,
  pointHeightM: number,
  viewDistanceM: number,
  cfg: AtmosphereConfig,
  densityScale = 1,
  valley = false,
): number {
  const hAvg = Math.max(0, (cameraHeightM + pointHeightM) / 2);
  const low = valley
    ? (cfg.valley.densityPerM * Math.exp(-Math.max(0, pointHeightM) / cfg.valley.heightM)) /
      (1 + Math.abs(cameraHeightM - pointHeightM) / cfg.valley.riseM)
    : 0;
  const optical =
    distanceM * low + distanceM * cfg.densityPerM * densityScale * Math.exp(-hAvg / cfg.scaleHeightM);
  const f = Math.min(cfg.maxHaze, 1 - Math.exp(-optical));
  return Math.max(f, smoothstep(cfg.fadeStartFraction * viewDistanceM, viewDistanceM, distanceM));
}
