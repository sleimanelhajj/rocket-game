/**
 * Deterministic tree/rock placement (pure, no Three.js). Spec: docs/specs/scatter.md §2.2.
 */
import type { ScatterKind, ScatterKindConfig } from '@/config/scatter';
import type { TerrainMaterialConfig } from '@/config/terrain-material';
import { sampleHeight, sampleHeightBilinear, sampleTriangleNormalY, type Heightfield } from '@/sim/world/heightfield';
import { createNoise2D, type Noise2D } from '@/sim/world/noise';
import { sampleField, woodlandCover } from './terrain-countryside';
import { terrainLayerWeights } from './terrain-layers';

export interface ScatterInstance {
  readonly kind: ScatterKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly scale: number;
  /** Deterministic value in [-1, 1] for per-instance colour variation. */
  readonly shade: number;
  /** Deterministic value in [0, 1): kept at distance while keep < distance fade (scatter.md §2.3). */
  readonly keep: number;
}

/** World rectangle [x0, x1) × [z0, z1); a cell belongs to the rect its jitter origin falls in. */
export interface ScatterRect {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}

export interface ScatterOptions {
  readonly seaLevelM: number;
  readonly launchPad: { readonly x: number; readonly z: number; readonly flatRadiusM: number };
  readonly kinds: readonly ScatterKindConfig[];
  readonly padClearanceM: number;
  /** Tier multiplier on every kind's density; 0 = no scatter. */
  readonly tierDensity: number;
  readonly layers: TerrainMaterialConfig;
  readonly clump: { readonly seed: number; readonly low: number; readonly high: number };
  /** Only cells whose origin is in this rect (a scatter tile); default the whole map. */
  readonly rect?: ScatterRect;
  readonly countryside?: boolean;
}

/** Half-step for the finite-difference surface normal (m). */
const NORMAL_STEP_M = 2.5;
const LAYER_INDEX = { grass: 1, rock: 2 } as const;

/** Y of the unit normal of the active ground surface at (x, z). */
export function surfaceNormalY(hf: Heightfield, x: number, z: number): number {
  if (hf.interpolation === 'triangles') return sampleTriangleNormalY(hf, x, z);
  const e = NORMAL_STEP_M;
  const dhdx = (sampleHeightBilinear(hf, x + e, z) - sampleHeightBilinear(hf, x - e, z)) / (2 * e);
  const dhdz = (sampleHeightBilinear(hf, x, z + e) - sampleHeightBilinear(hf, x, z - e)) / (2 * e);
  return 1 / Math.hypot(dhdx, 1, dhdz);
}

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Hash of (cell, salt) → [0, 1). */
export function hash01(i: number, j: number, salt: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function clumpFactor(noise: Noise2D, c: ScatterKindConfig, o: ScatterOptions, x: number, z: number): number {
  if (c.clumpWavelengthM <= 0) return 1;
  const n01 = noise(x / c.clumpWavelengthM, z / c.clumpWavelengthM) * 0.5 + 0.5;
  return smoothstep(o.clump.low, o.clump.high, n01);
}

/** Forest interior, windbreaks along field margins, and very occasional solitary meadow trees. */
export function standDensity(x: number, z: number, heightM: number, slope: number) {
  const forest = woodlandCover(x, z);
  if (forest >= 0.4) return 0.15 + 0.85 * forest;
  const field = sampleField(x, z);
  if (heightM >= 12 && heightM <= 290 && slope < 0.07) {
    if (field.edgeM <= 2.2) return 0.39;
    if (field.crop > 0.23) return 0;
  }
  return 0.016 + 2.15 * forest * forest;
}

function cellRange(lo: number, hi: number, half: number, spacing: number, cells: number): [number, number] {
  return [Math.max(0, Math.ceil((lo + half) / spacing)), Math.min(cells, Math.ceil((hi + half) / spacing))];
}

function placeKind(
  hf: Heightfield,
  c: ScatterKindConfig,
  kindIndex: number,
  o: ScatterOptions,
  noise: Noise2D,
  out: ScatterInstance[],
): void {
  const half = hf.halfExtentM;
  const cells = Math.floor((2 * half) / c.spacingM);
  const r = o.rect ?? { x0: -half, z0: -half, x1: half, z1: half };
  const [i0, i1] = cellRange(r.x0, r.x1, half, c.spacingM, cells);
  const [j0, j1] = cellRange(r.z0, r.z1, half, c.spacingM, cells);
  const minPadR = o.launchPad.flatRadiusM + o.padClearanceM;
  const salt = (kindIndex + 1) * 8;
  const mapped = o.countryside && c.kind !== 'rock';
  const multiplier = c.kind === 'broadleaf' && o.tierDensity >= 0.6 ? 3.3 : 2.45;
  const accept = mapped ? Math.min(1, c.density * o.tierDensity * multiplier) : c.density * o.tierDensity;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const roll = hash01(i, j, salt);
      if (roll >= accept) continue; // cheap early-outs first, terrain sampling last
      const x = -half + (i + hash01(i, j, salt + 1)) * c.spacingM;
      const z = -half + (j + hash01(i, j, salt + 2)) * c.spacingM;
      const padDistance = Math.hypot(x - o.launchPad.x, z - o.launchPad.z);
      if (padDistance < minPadR) continue;
      const ground = sampleHeight(hf, x, z);
      const h = ground - o.seaLevelM;
      if (h < c.minHeightM || h > c.maxHeightM) continue;
      const ny = surfaceNormalY(hf, x, z);
      let clump = mapped ? standDensity(x, z, h, 1 - ny) : clumpFactor(noise, c, o, x, z);
      if (mapped && hf.interpolation !== 'triangles' && padDistance < 300) {
        // The compact menu hillside has no crop parcels. Grow loose copses behind the clearing.
        const grove = 0.62 + 0.57 * noise(x / 47, z / 47) + 0.18 * noise(x / 18, z / 18);
        clump = Math.max(clump, grove * (1 - smoothstep(138, 300, padDistance)));
      }
      if (roll >= accept * clump) continue;
      if (1 - ny > c.maxSlope) continue;
      const w = terrainLayerWeights(h, ny, 0, o.layers)[LAYER_INDEX[c.layer]];
      if (roll >= accept * w * clump) continue;
      const scale = c.minScale + (c.maxScale - c.minScale) * hash01(i, j, salt + 3);
      out.push({
        kind: c.kind,
        x,
        y: ground - c.sinkM * scale,
        z,
        yawRad: hash01(i, j, salt + 4) * 2 * Math.PI,
        scale,
        shade: hash01(i, j, salt + 5) * 2 - 1,
        keep: hash01(i, j, salt + 6),
      });
    }
  }
}

export function scatterPlacements(hf: Heightfield, opts: ScatterOptions): ScatterInstance[] {
  const out: ScatterInstance[] = [];
  if (opts.tierDensity <= 0) return out;
  const noise = createNoise2D(opts.clump.seed);
  opts.kinds.forEach((c, k) => placeKind(hf, c, k, opts, noise, out));
  return out;
}

/** Tile index → world rect (tiles start at −halfExtent). */
export function scatterTileRect(ti: number, tj: number, tileM: number, halfExtentM: number): ScatterRect {
  const x0 = -halfExtentM + ti * tileM;
  const z0 = -halfExtentM + tj * tileM;
  return { x0, z0, x1: x0 + tileM, z1: z0 + tileM };
}

/** Tiles whose rect comes within radiusM of (x, z), nearest first. */
export function scatterTilesAround(
  x: number,
  z: number,
  radiusM: number,
  tileM: number,
  halfExtentM: number,
): { ti: number; tj: number; d: number }[] {
  const count = Math.ceil((2 * halfExtentM) / tileM);
  const lo = (v: number): number => Math.max(0, Math.floor((v - radiusM + halfExtentM) / tileM));
  const hi = (v: number): number => Math.min(count - 1, Math.floor((v + radiusM + halfExtentM) / tileM));
  const out: { ti: number; tj: number; d: number }[] = [];
  for (let tj = lo(z); tj <= hi(z); tj++) {
    for (let ti = lo(x); ti <= hi(x); ti++) {
      const r = scatterTileRect(ti, tj, tileM, halfExtentM);
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
      if (d <= radiusM) out.push({ ti, tj, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

/**
 * Distance thinning: 1 inside nearM, (nearM / d)² beyond (constant trees per screen area), 0 from farM.
 */
export function scatterFade(d: number, nearM: number, farM: number): number {
  if (d <= nearM) return 1;
  if (d >= farM) return 0;
  const k = nearM / d;
  return k * k;
}

/**
 * The height above the highest possible placement is a lower bound on vertical distance.
 * It preserves horizontal density on the ground and tapers the footprint at altitude.
 */
export function selectScatterAround(
  tiles: readonly (readonly ScatterInstance[])[],
  x: number,
  z: number,
  nearM: number,
  farM: number,
  cap: number,
  excessHeightM = 0,
): ScatterInstance[] {
  const nearSq = nearM * nearM;
  const farSq = farM * farM;
  const heightSq = excessHeightM * excessHeightM;
  const picked: { p: ScatterInstance; dSq: number }[] = [];
  for (const tile of tiles) {
    for (const p of tile) {
      const dx = p.x - x;
      const dz = p.z - z;
      const dSq = dx * dx + dz * dz + heightSq;
      // Same strict acceptance as scatterFade, without a square root or division per candidate.
      if (dSq <= nearSq ? p.keep < 1 : dSq < farSq && p.keep * dSq < nearSq) picked.push({ p, dSq });
    }
  }
  if (picked.length > cap) {
    picked.sort((a, b) => a.dSq - b.dSq);
    picked.length = cap;
  }
  return picked.map((e) => e.p);
}
