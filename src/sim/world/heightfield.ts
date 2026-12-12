import { clamp, lerp } from '@/core/math';
import type { EnvironmentConfig } from '@/config/environment';
import { createNoise2D, fbm01 } from './noise';

/**
 * Regular square height grid centred on the origin. Spec: docs/specs/environment-sandbox.md §2.1.
 * Vertex (i, j) is at x = -halfExtentM + i·cellSizeM, z = -halfExtentM + j·cellSizeM;
 * heights are row-major by z: heights[j · verticesPerSide + i].
 */
export interface Heightfield {
  readonly cellsPerSide: number;
  readonly verticesPerSide: number;
  readonly cellSizeM: number;
  readonly halfExtentM: number;
  readonly heights: Float32Array;
}

/** Seed offset so the coastline noise is uncorrelated with the hills noise. */
const COAST_SEED_SALT = 0x9e3779b9;

const smoothstep = (edge0: number, edge1: number, x: number): number => {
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

/** Deterministically generates the sandbox heightfield for (config, seed). */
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

/** Bilinear height at world (x, z); positions outside the map are clamped to the edge. */
export function sampleHeightBilinear(hf: Heightfield, x: number, z: number): number {
  const n = hf.cellsPerSide;
  const gx = clamp((x + hf.halfExtentM) / hf.cellSizeM, 0, n);
  const gz = clamp((z + hf.halfExtentM) / hf.cellSizeM, 0, n);
  const i = Math.min(Math.floor(gx), n - 1);
  const j = Math.min(Math.floor(gz), n - 1);
  const u = gx - i;
  const v = gz - j;
  const h00 = heightAtVertex(hf, i, j);
  const h10 = heightAtVertex(hf, i + 1, j);
  const h01 = heightAtVertex(hf, i, j + 1);
  const h11 = heightAtVertex(hf, i + 1, j + 1);
  return lerp(lerp(h00, h10, u), lerp(h01, h11, u), v);
}
