/**
 * Sum-of-sines ocean waves (pure CPU mirror of the water shader). Spec: docs/specs/ocean.md §2.2.
 */
import { DEG2RAD } from '@/core/math';
import type { OceanWave } from '@/config/ocean';

export interface PreparedWave {
  readonly dirX: number;
  readonly dirZ: number;
  /** Wave number 2π/λ (rad/m). */
  readonly k: number;
  /** Angular frequency √(g·k) (rad/s). */
  readonly omega: number;
  readonly amplitudeM: number;
}

export function prepareWaves(waves: readonly OceanWave[], gravityMps2: number): PreparedWave[] {
  return waves.map((w) => {
    const k = (2 * Math.PI) / w.wavelengthM;
    return {
      dirX: Math.cos(w.dirDeg * DEG2RAD),
      dirZ: Math.sin(w.dirDeg * DEG2RAD),
      k,
      omega: Math.sqrt(gravityMps2 * k),
      amplitudeM: w.amplitudeM,
    };
  });
}

const phase = (w: PreparedWave, x: number, z: number, tS: number): number =>
  w.k * (w.dirX * x + w.dirZ * z) - w.omega * tS;

export function waveHeightAt(x: number, z: number, tS: number, waves: readonly PreparedWave[]): number {
  return waves.reduce((h, w) => h + w.amplitudeM * Math.sin(phase(w, x, z, tS)), 0);
}

export function waveSlopeAt(
  x: number,
  z: number,
  tS: number,
  waves: readonly PreparedWave[],
): { dhdx: number; dhdz: number } {
  let dhdx = 0;
  let dhdz = 0;
  for (const w of waves) {
    const c = w.amplitudeM * w.k * Math.cos(phase(w, x, z, tS));
    dhdx += c * w.dirX;
    dhdz += c * w.dirZ;
  }
  return { dhdx, dhdz };
}

export function waveNormalAt(
  x: number,
  z: number,
  tS: number,
  waves: readonly PreparedWave[],
): { x: number; y: number; z: number } {
  if (waves.length === 0) return { x: 0, y: 1, z: 0 };
  const s = waveSlopeAt(x, z, tS, waves);
  const len = Math.hypot(s.dhdx, 1, s.dhdz);
  return { x: -s.dhdx / len, y: 1 / len, z: -s.dhdz / len };
}
