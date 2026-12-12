/**
 * Erosion surface masks (flow, deposit) stored next to the height map. Spec: docs/specs/terrain-erosion.md §5.
 * Pure (no fetch/DOM); no `@/` imports so the offline erosion script can load it with Node.
 */

export type TerrainMaskChannels = readonly ['flow', 'deposit'];

/** `masks` field of the height map metadata. `file` is relative to the metadata file. */
export interface TerrainMasksMeta {
  readonly format: 'u8x2';
  readonly channels: TerrainMaskChannels;
  readonly file: string;
}

/** Per-vertex masks in [0, 1], same vertex order as the heights (row-major by game z). */
export interface TerrainMasks {
  readonly verticesPerSide: number;
  /** Drainage (streams, gullies, rivers). */
  readonly flow: Float32Array;
  /** Settled material (lake infill, scree, valley-floor gravel). */
  readonly deposit: Float32Array;
}

const CHANNELS = 2;
const BYTE_MAX = 255;

export function parseTerrainMasks(meta: TerrainMasksMeta, verticesPerSide: number, buffer: ArrayBuffer): TerrainMasks {
  if (meta.format !== 'u8x2') throw new Error(`terrain masks: unsupported format ${String(meta.format)}`);
  if (meta.channels?.length !== CHANNELS || meta.channels[0] !== 'flow' || meta.channels[1] !== 'deposit')
    throw new Error('terrain masks: channels must be ["flow", "deposit"]');
  const count = verticesPerSide * verticesPerSide;
  if (buffer.byteLength !== count * CHANNELS)
    throw new Error(`terrain masks: buffer length ${buffer.byteLength} ≠ expected ${count * CHANNELS}`);
  const bytes = new Uint8Array(buffer);
  const flow = new Float32Array(count);
  const deposit = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    flow[k] = bytes[k * CHANNELS]! / BYTE_MAX;
    deposit[k] = bytes[k * CHANNELS + 1]! / BYTE_MAX;
  }
  return { verticesPerSide, flow, deposit };
}

/** Inverse of parse (tooling + tests). Clamps to [0, 1]. */
export function encodeTerrainMasks(masks: TerrainMasks): ArrayBuffer {
  const count = masks.flow.length;
  const bytes = new Uint8Array(count * CHANNELS);
  const q = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * BYTE_MAX);
  for (let k = 0; k < count; k++) {
    bytes[k * CHANNELS] = q(masks.flow[k]!);
    bytes[k * CHANNELS + 1] = q(masks.deposit[k]!);
  }
  return bytes.buffer;
}

export function maskAtVertex(masks: TerrainMasks, i: number, j: number): { flow: number; deposit: number } {
  const k = j * masks.verticesPerSide + i;
  return { flow: masks.flow[k] ?? 0, deposit: masks.deposit[k] ?? 0 };
}
