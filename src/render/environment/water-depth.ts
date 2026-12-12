/**
 * Water depth bake for the ocean shader (pure). Spec: docs/specs/ocean.md §2.4.
 * One byte per heightfield vertex, same row-major layout: 0 = land/shoreline, 255 = deepAtM or deeper.
 */
import type { Heightfield } from '@/sim/world/heightfield';

const MAX_BYTE = 255;

export function buildWaterDepthData(hf: Heightfield, seaLevelM: number, deepAtM: number): Uint8Array {
  const out = new Uint8Array(hf.heights.length);
  for (let k = 0; k < hf.heights.length; k++) {
    const depth01 = Math.min(1, Math.max(0, (seaLevelM - (hf.heights[k] ?? seaLevelM)) / deepAtM));
    out[k] = Math.round(depth01 * MAX_BYTE);
  }
  return out;
}
