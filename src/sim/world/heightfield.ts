import { clamp, lerp } from '@/core/math';
import type { EnvironmentConfig } from '@/config/environment';
import { createNoise2D, fbm01 } from './noise';

/**
 * Regular square height grid centred on the origin. Spec: docs/specs/island-environment.md §2.1.
 * Vertex (i, j) is at x = -halfExtentM + i·cellSizeM, z = -halfExtentM + j·cellSizeM;
 * heights are row-major by z: heights[j · verticesPerSide + i].
 */
export interface Heightfield {
  readonly cellsPerSide: number;
  readonly verticesPerSide: number;
  readonly cellSizeM: number;
  readonly halfExtentM: number;
  readonly heights: Float32Array;
  /** Vertices supporting model foundations or road strips at all visible distances. */
  readonly contactVertices?: Uint8Array;
  /** Base terrain defaults to bilinear. Distance Run samples the two faces of each terrain cell. */
  readonly interpolation?: 'bilinear' | 'triangles';
}

/** Seed offset so the coastline noise is uncorrelated with the hills noise. */
const COAST_SEED_SALT = 0x9e3779b9;

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

export function heightAtVertex(hf: Heightfield, i: number, j: number): number {
  return hf.heights[j * hf.verticesPerSide + i] ?? 0;
}

/** Height formula at a world position (before grid sampling). */
function createHeightFunction(
  cfg: EnvironmentConfig,
  seed: number,
  cellSizeM: number,
): (x: number, z: number) => number {
  const hillNoise = createNoise2D(seed);
  const coastNoise = createNoise2D((seed ^ COAST_SEED_SALT) >>> 0);
  const coastCfg = { ...cfg.noise, octaves: 3, baseWavelengthM: cfg.island.coastWavelengthM };
  const { island, launchPad: pad } = cfg;
  // Grow the flat zone by one cell diagonal so bilinear sampling is exactly flat within flatRadiusM.
  const flatRadiusM = pad.flatRadiusM + cellSizeM * Math.SQRT2;

  return (x, z) => {
    const fbm = fbm01(hillNoise, x, z, cfg.noise);
    const hills = clamp((fbm - 0.5) * cfg.hillContrast + 0.5, 0, 1);
    const land = cfg.landBaseM + cfg.hillHeightM * Math.pow(hills, cfg.hillExponent);

    const coastWobble = (fbm01(coastNoise, x, z, coastCfg) - 0.5) * 2 * island.coastNoiseAmp;
    const dCoast = Math.hypot(x, z) * (1 + coastWobble);
    const landMask = 1 - smoothstep(island.innerRadiusM, island.outerRadiusM, dCoast);
    const h = lerp(cfg.seaFloorM, land, landMask);

    const dPad = Math.hypot(x - pad.centerX, z - pad.centerZ);
    const padWeight = 1 - smoothstep(flatRadiusM, flatRadiusM + pad.blendM, dPad);
    return lerp(h, pad.heightM, padWeight);
  };
}

/** Deterministically generates the island heightfield for (config, seed). */
export function generateHeightfield(cfg: EnvironmentConfig, seed: number): Heightfield {
  const n = cfg.cellsPerSide;
  const verts = n + 1;
  const cellSizeM = (2 * cfg.halfExtentM) / n;
  const heightAt = createHeightFunction(cfg, seed, cellSizeM);
  const heights = new Float32Array(verts * verts);
  for (let j = 0; j < verts; j++) {
    const z = -cfg.halfExtentM + j * cellSizeM;
    for (let i = 0; i < verts; i++) {
      heights[j * verts + i] = heightAt(-cfg.halfExtentM + i * cellSizeM, z);
    }
  }
  return { cellsPerSide: n, verticesPerSide: verts, cellSizeM, halfExtentM: cfg.halfExtentM, heights };
}

/** Interpolate a height or mask on the two faces split by the (0,0) to (1,1) diagonal. */
export function triangleSample(data: Float32Array, k: number, stride: number, u: number, v: number): number {
  const start = data[k] ?? 0;
  const opposite = data[k + stride + 1] ?? 0;
  const side = data[k + (u > v ? 1 : stride)] ?? 0;
  return start + Math.max(u, v) * (side - start) + Math.min(u, v) * (opposite - side);
}

function gridCoordinate(hf: Heightfield, value: number): number {
  return clamp((value + hf.halfExtentM) / hf.cellSizeM, 0, hf.cellsPerSide);
}

/** Height at world (x, z) on the selected surface. Clamp outside queries to the edge. */
export function sampleHeight(hf: Heightfield, x: number, z: number): number {
  return hf.interpolation === 'triangles'
    ? sampleTriangle(hf, x, z, 'height')
    : sampleHeightBilinear(hf, x, z);
}

/** Vertical component of the selected terrain triangle's unit normal. */
export function sampleTriangleNormalY(hf: Heightfield, x: number, z: number): number {
  return sampleTriangle(hf, x, z, 'normalY');
}

function sampleTriangle(hf: Heightfield, x: number, z: number, query: 'height' | 'normalY'): number {
  const gx = gridCoordinate(hf, x);
  const gz = gridCoordinate(hf, z);
  const i = Math.min(Math.floor(gx), hf.cellsPerSide - 1);
  const j = Math.min(Math.floor(gz), hf.cellsPerSide - 1);
  const k = j * hf.verticesPerSide + i;
  const u = gx - i;
  const v = gz - j;
  if (query === 'height') return triangleSample(hf.heights, k, hf.verticesPerSide, u, v);
  // The two axis-aligned edges have the same run. Swapping X and Z leaves normal Y unchanged.
  const side = hf.heights[k + (u > v ? 1 : hf.verticesPerSide)]!;
  const a = side - hf.heights[k]!;
  const b = hf.heights[k + hf.verticesPerSide + 1]! - side;
  const cell = hf.cellSizeM;
  return cell / Math.sqrt(cell * cell + a * a + b * b);
}

/** Explicit four-corner blend, independent of the grid's active interpolation. */
export function sampleHeightBilinear(hf: Heightfield, x: number, z: number): number {
  const gx = gridCoordinate(hf, x);
  const gz = gridCoordinate(hf, z);
  const i = Math.min(Math.floor(gx), hf.cellsPerSide - 1);
  const j = Math.min(Math.floor(gz), hf.cellsPerSide - 1);
  const u = gx - i;
  const v = gz - j;
  const h00 = heightAtVertex(hf, i, j);
  const h10 = heightAtVertex(hf, i + 1, j);
  const h01 = heightAtVertex(hf, i, j + 1);
  const h11 = heightAtVertex(hf, i + 1, j + 1);
  return lerp(lerp(h00, h10, u), lerp(h01, h11, u), v);
}
