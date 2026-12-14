/**
 * Grass tufts and bushes near the camera: deterministic jittered-grid placement on grass ground.
 * Spec: docs/specs/vegetation.md §3.5. Pure (tested); the layer that draws it is ground-cover.ts.
 */
import type { GroundCoverKind, GroundCoverKindConfig } from '@/config/vegetation';
import type { TerrainMaterialConfig } from '@/config/terrain-material';
import { sampleHeight, type Heightfield } from '@/sim/world/heightfield';
import { createNoise2D } from '@/sim/world/noise';
import { inverseLerp } from '@/core/math';
import type { TerrainMasks } from '@/sim/world/terrain-masks';
import { terrainLayerWeights } from './terrain-layers';
import { hash01, surfaceNormalY, type ScatterRect } from './scatter-placement';

export interface GroundCoverInstance {
  readonly kind: GroundCoverKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly scale: number;
  /** [-1, 1] brightness jitter. */
  readonly shade: number;
}

export interface GroundCoverOptions {
  /** World x/z rectangle [x0, x1) × [z0, z1). */
  readonly rect: ScatterRect;
  readonly seaLevelM: number;
  readonly launchPad: { readonly x: number; readonly z: number; readonly flatRadiusM: number };
  readonly markerRadiusM?: number;
  readonly padClearanceM: number;
  readonly kinds: readonly GroundCoverKindConfig[];
  readonly layers: TerrainMaterialConfig;
  readonly masks: TerrainMasks | null;
}

/** Minimum height above sea (keeps tufts off the wet beach line). */
const MIN_ABOVE_SEA_M = 0.5;
const PATCH_M = 14;
const patchNoise = createNoise2D(147);

export function groundCoverPlacements(hf: Heightfield, o: GroundCoverOptions): GroundCoverInstance[] {
  const out: GroundCoverInstance[] = [];
  const { x0, z0, x1, z1 } = o.rect;
  const clear = (o.markerRadiusM ?? o.launchPad.flatRadiusM) + o.padClearanceM;
  o.kinds.forEach((k, salt) => {
    const s = k.spacingM;
    // global grid (so cells line up across rects); a candidate belongs to the rect that contains it
    for (let j = Math.floor(z0 / s) - 1; j <= Math.ceil(z1 / s); j++) {
      for (let i = Math.floor(x0 / s) - 1; i <= Math.ceil(x1 / s); i++) {
        const x = (i + hash01(i, j, salt * 4)) * s;
        const z = (j + hash01(i, j, salt * 4 + 1)) * s;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        if (Math.abs(x) >= hf.halfExtentM || Math.abs(z) >= hf.halfExtentM) continue;
        if (Math.hypot(x - o.launchPad.x, z - o.launchPad.z) < clear) continue;
        const patch = inverseLerp(-0.5, 0.37, patchNoise(x / PATCH_M, z / PATCH_M));
        if (hash01(i, j, salt * 4 + 2) >= k.density * (0.13 + 0.87 * patch)) continue;
        const y = sampleHeight(hf, x, z);
        if (y - o.seaLevelM < MIN_ABOVE_SEA_M) continue;
        const ny = surfaceNormalY(hf, x, z);
        if (1 - ny > k.maxSlope) continue;
        const grass = terrainLayerWeights(y - o.seaLevelM, ny, 0, o.layers, maskAt(hf, o.masks, x, z))[1];
        const roll = hash01(i, j, salt * 4 + 3);
        if (roll >= grass) continue;
        out.push({
          kind: k.kind,
          x,
          y,
          z,
          yawRad: hash01(i, j, salt * 4 + 50) * 2 * Math.PI,
          scale: k.minScale + (k.maxScale - k.minScale) * (0.55 * patch + 0.45 * hash01(j, i, salt + 17)),
          shade: hash01(i + 7, j - 3, salt + 29) * 2 - 1,
        });
      }
    }
  });
  return out;
}

function maskAt(hf: Heightfield, masks: TerrainMasks | null, x: number, z: number): { flow: number; deposit: number } | undefined {
  if (!masks) return undefined;
  const i = Math.round((x + hf.halfExtentM) / hf.cellSizeM);
  const j = Math.round((z + hf.halfExtentM) / hf.cellSizeM);
  const k = j * masks.verticesPerSide + i;
  return { flow: masks.flow[k] ?? 0, deposit: masks.deposit[k] ?? 0 };
}

/** Cells (cellM squares, index ci/cj with origin at world 0) overlapping the radius, nearest first. */
export function groundCoverCellsAround(
  x: number,
  z: number,
  radiusM: number,
  cellM: number,
): { ci: number; cj: number; d: number }[] {
  if (radiusM <= 0) return [];
  const out: { ci: number; cj: number; d: number }[] = [];
  for (let cj = Math.floor((z - radiusM) / cellM); cj <= Math.floor((z + radiusM) / cellM); cj++) {
    for (let ci = Math.floor((x - radiusM) / cellM); ci <= Math.floor((x + radiusM) / cellM); ci++) {
      const nx = Math.min(Math.max(x, ci * cellM), (ci + 1) * cellM);
      const nz = Math.min(Math.max(z, cj * cellM), (cj + 1) * cellM);
      const d = Math.hypot(nx - x, nz - z);
      if (d <= radiusM) out.push({ ci, cj, d });
    }
  }
  return out.sort((a, b) => a.d - b.d || a.cj - b.cj || a.ci - b.ci);
}
