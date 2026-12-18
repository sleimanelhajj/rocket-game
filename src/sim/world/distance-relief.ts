/** Reuse Island 01 at two scales, once per course. Spec: island-environment.md §2.3. */
import { lerp } from '@/core/math';
import { sampleHeightBilinear, smoothstep } from './heightfield';
import { createGridNoise } from './noise';
import type { IslandWorld } from './island-world';
import type { TerrainMasks } from './terrain-masks';

export type DistanceReliefSource = Pick<IslandWorld, 'heightfield' | 'launchPad' | 'seaLevel' | 'seed'> & {
  readonly masks: Pick<TerrainMasks, 'flow'> | null;
};

// Keep the original skyline at its original distance, fading out before the old coast.
const SKYLINE_M = 5300;
const BLEND_END_M = 7100;
const RIDGE_SPACING_M = 2600;
const FOLD_SPACING_M = 820;

/** Preserve both sides of every mixed water/land cell, including its diagonal. */
function touchesSea(h: Float32Array, k: number, n: number, sea: number) {
  return (
    h[k - 1]! <= sea ||
    h[k + 1]! <= sea ||
    h[k - n - 1]! <= sea ||
    h[k - n]! <= sea ||
    h[k - n + 1]! <= sea ||
    h[k + n - 1]! <= sea ||
    h[k + n]! <= sea ||
    h[k + n + 1]! <= sea
  );
}

export function distanceRelief(world: DistanceReliefSource, scale: number): Float32Array {
  const { heightfield: source, launchPad: pad, seaLevel: sea } = world;
  const { verticesPerSide: n, heights } = source;
  const result = heights.slice();
  const cell = source.cellSizeM * scale;
  const originX = -(source.halfExtentM + pad.x) * scale;
  const originZ = -(source.halfExtentM + pad.z) * scale;
  const noise = (spacing: number) =>
    createGridNoise(world.seed ^ 0x25ad7, n, cell, originX, originZ, spacing);
  const ridges = noise(RIDGE_SPACING_M);
  const folds = noise(FOLD_SPACING_M);
  const flat = pad.flatRadiusM + cell * Math.SQRT2;
  const flow = world.masks?.flow;
  const courseCoast = source.halfExtentM * scale === 20000 && pad.z * scale === 10400;

  for (let j = 1; j < n - 1; j++) {
    const z = j * cell + originZ;
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      const h = heights[k]!;
      const land = h - sea;
      const x = i * cell + originX;
      let inland = Infinity;
      if (courseCoast) {
        // Keep the launch and northern margins narrow, with headlands
        // and sheltered bays on the long flanks of the island.
        const north = Math.abs(z + 6400);
        const side = Math.abs(x);
        if (side > 6600 || north > 8000) {
          result[k] = sea - 30;
          continue;
        }
        const width = 5450 + 610 * ridges(i, j) + 320 * folds(i, j);
        inland = 7400 * (1 - Math.pow((side / width) ** 5 + (north / 7400) ** 5, 0.2));
        if (inland <= 0) {
          result[k] = sea - 30 * smoothstep(0, 460, -inland);
          continue;
        }
      }
      if (land <= 6 || touchesSea(heights, k, n, sea)) continue;

      const radius2 = x * x + z * z;
      if (radius2 <= flat * flat) {
        // The u16 heightmap quantizes the authored pad by a few millimetres.
        result[k] = pad.heightM;
        continue;
      }

      // The wider island supplies the valleys and highlands. A folded noise contour
      // breaks up the long slopes, with less uplift in the authored drainage channels.
      const crest = Math.max(0, 1 - Math.abs(ridges(i, j) + 0.32 * folds(i, j)));
      const uplift = (205 + Math.min(land, 350) * 0.3) * (crest * crest * crest);
      const channel = flow ? 1 - 0.65 * flow[k]! : 1;
      const shore = land >= 36 ? 1 : smoothstep(6, 36, land);
      let hill = h + uplift * channel * shore;

      if (radius2 < BLEND_END_M * BLEND_END_M) {
        const local = sampleHeightBilinear(source, pad.x + x, pad.z + z);
        const r = Math.sqrt(radius2);
        const weight = (1 - smoothstep(SKYLINE_M, BLEND_END_M, r)) * smoothstep(0, 24, local - sea);
        hill = lerp(hill, local, weight);
        hill = lerp(h, hill, smoothstep(flat, flat + 2 * cell, r));
      }
      result[k] = inland >= 510 ? hill : lerp(sea, hill, smoothstep(0, 510, inland));
    }
  }
  return result;
}
