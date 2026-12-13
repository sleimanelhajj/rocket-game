import { createRng } from '@/core/math';
import type { NoiseConfig } from '@/config/environment';

/** 2D noise function returning values in [-1, 1]; 0 at integer lattice points. */
export type Noise2D = (x: number, y: number) => number;

const PERM_SIZE = 256;
const GRADIENT_COUNT = 8;
/** Max |value| of 2D Perlin noise with unit gradients is √½; scale to reach ±1. */
const OUTPUT_SCALE = Math.SQRT2;

const GRAD_X = Array.from({ length: GRADIENT_COUNT }, (_, k) => Math.cos((k / GRADIENT_COUNT) * Math.PI * 2));
const GRAD_Y = Array.from({ length: GRADIENT_COUNT }, (_, k) => Math.sin((k / GRADIENT_COUNT) * Math.PI * 2));

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

function buildPermutation(seed: number): Uint8Array {
  const rng = createRng(seed);
  const p = new Uint8Array(PERM_SIZE * 2);
  for (let i = 0; i < PERM_SIZE; i++) p[i] = i;
  for (let i = PERM_SIZE - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = p[i] ?? 0;
    p[i] = p[j] ?? 0;
    p[j] = tmp;
  }
  for (let i = 0; i < PERM_SIZE; i++) p[i + PERM_SIZE] = p[i] ?? 0;
  return p;
}

/** Shared interpolation kernel for point and regular-grid samples. */
function createLattice(seed: number) {
  const perm = buildPermutation(seed);
  // The duplicated permutation keeps all four corner lookups within the table,
  // including the row after 255. Both corners in a column reuse its offset.
  const dotGrad = (index: number, dx: number, dy: number): number => {
    const g = perm[index]! % GRADIENT_COUNT;
    return GRAD_X[g]! * dx + GRAD_Y[g]! * dy;
  };

  return (col: number, row: number, fx: number, fy: number, u: number, v: number) => {
    const left = perm[col]! + row;
    const right = perm[col + 1]! + row;
    const n00 = dotGrad(left, fx, fy);
    const n10 = dotGrad(right, fx - 1, fy);
    const n01 = dotGrad(left + 1, fx, fy - 1);
    const n11 = dotGrad(right + 1, fx - 1, fy - 1);
    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    const value = (nx0 + (nx1 - nx0) * v) * OUTPUT_SCALE;
    return Math.max(-1, Math.min(1, value));
  };
}

/** Seeded 2D gradient (Perlin-style) noise. Deterministic, dependency-free. */
export function createNoise2D(seed: number): Noise2D {
  const sample = createLattice(seed);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    return sample(x0 & 255, y0 & 255, fx, fy, fade(fx), fade(fy));
  };
}

/** Cache O(n) coordinates for an n by n grid. Call with integer vertex indices. */
export function createGridNoise(
  seed: number, n: number, cell: number, originX: number, originZ: number, spacing: number,
): Noise2D {
  const sample = createLattice(seed);
  const axis = (origin: number) => Array.from({ length: n }, (_, i) => {
    const p = (origin + i * cell) / spacing;
    const lattice = Math.floor(p);
    const fraction = p - lattice;
    return { index: lattice & 255, fraction, weight: fade(fraction) };
  });
  const columns = axis(originX);
  const rows = axis(originZ);
  return (i, j) => {
    const x = columns[i]!;
    const z = rows[j]!;
    return sample(x.index, z.index, x.fraction, z.fraction, x.weight, z.weight);
  };
}

/** Fractal (fBm) sum of octaves at world position (x, z) in meters, normalised to [0, 1]. */
export function fbm01(noise: Noise2D, x: number, z: number, cfg: NoiseConfig): number {
  let freq = 1 / cfg.baseWavelengthM;
  let amp = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < cfg.octaves; o++) {
    sum += amp * noise(x * freq, z * freq);
    norm += amp;
    amp *= cfg.persistence;
    freq *= cfg.lacunarity;
  }
  const v = norm > 0 ? sum / norm : 0;
  return Math.max(0, Math.min(1, (v + 1) / 2));
}
