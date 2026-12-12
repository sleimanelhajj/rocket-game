/**
 * Blender-authored height map asset (u16 samples + JSON metadata) → Heightfield.
 * Spec: docs/specs/terrain-authoring.md §4. Pure: no fetch/DOM here (loading lives in game/).
 */
import type { Heightfield } from './heightfield';
import type { TerrainMasksMeta } from './terrain-masks';

export interface HeightmapMeta {
  readonly format: 'u16le';
  readonly version: 1 | number;
  readonly verticesPerSide: number;
  readonly halfExtentM: number;
  readonly minHeightM: number;
  readonly maxHeightM: number;
  readonly seaLevelM: number;
  readonly launchPad: { readonly x: number; readonly z: number; readonly heightM: number; readonly flatRadiusM: number };
  /** Optional erosion masks next to the height map (terrain-erosion.md §5). */
  readonly masks?: TerrainMasksMeta;
}

const U16_MAX = 65535;
const BYTES_PER_SAMPLE = 2;
const SUPPORTED_VERSION = 1;

function validate(meta: HeightmapMeta): void {
  if (meta.format !== 'u16le') throw new Error(`heightmap: unsupported format ${String(meta.format)}`);
  if (meta.version !== SUPPORTED_VERSION) throw new Error(`heightmap: unsupported version ${meta.version}`);
  if (!Number.isInteger(meta.verticesPerSide) || meta.verticesPerSide < 2)
    throw new Error(`heightmap: invalid verticesPerSide ${meta.verticesPerSide}`);
  if (!(meta.maxHeightM > meta.minHeightM)) throw new Error('heightmap: maxHeightM must exceed minHeightM');
  if (!(meta.halfExtentM > 0)) throw new Error('heightmap: halfExtentM must be positive');
}

export function parseHeightmapAsset(meta: HeightmapMeta, buffer: ArrayBuffer): Heightfield {
  validate(meta);
  const n = meta.verticesPerSide;
  const expected = n * n * BYTES_PER_SAMPLE;
  if (buffer.byteLength !== expected)
    throw new Error(`heightmap: buffer length ${buffer.byteLength} ≠ expected ${expected}`);

  const view = new DataView(buffer);
  const range = meta.maxHeightM - meta.minHeightM;
  const heights = new Float32Array(n * n);
  for (let k = 0; k < heights.length; k++) {
    heights[k] = meta.minHeightM + (range * view.getUint16(k * BYTES_PER_SAMPLE, true)) / U16_MAX;
  }
  const cellsPerSide = n - 1;
  return { cellsPerSide, verticesPerSide: n, cellSizeM: (2 * meta.halfExtentM) / cellsPerSide, halfExtentM: meta.halfExtentM, heights };
}

/** Inverse of parse (used by tests and tooling). Clamps to [min, max]. */
export function encodeHeightmapU16(heights: Float32Array, meta: HeightmapMeta): ArrayBuffer {
  const buffer = new ArrayBuffer(heights.length * BYTES_PER_SAMPLE);
  const view = new DataView(buffer);
  const range = meta.maxHeightM - meta.minHeightM;
  heights.forEach((h, k) => {
    const t = Math.min(1, Math.max(0, (h - meta.minHeightM) / range));
    view.setUint16(k * BYTES_PER_SAMPLE, Math.round(t * U16_MAX), true);
  });
  return buffer;
}
