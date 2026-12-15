/**
 * Common land-use map for farmland, woodland planting and terrain shading.
 * Bilinear value noise shares texel centres with the GPU. Four unrelated world
 * scales keep the 256² lookup periodic without repeating the whole landscape.
 */
import { createRng } from '@/core/math';

const random = createRng(750419);
export const countryValues = Uint8Array.from({ length: 256 * 256 }, () => random.next() * 256);
function lookup(i: number, j: number) {
  return countryValues[(i & 255) + (j & 255) * 256]! / 255;
}

function value(x: number, z: number, metres: number) {
  const u = x / metres;
  const v = z / metres;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const tx = u - i;
  const tz = v - j;
  return (
    (lookup(i, j) * (1 - tx) + lookup(i + 1, j) * tx) * (1 - tz) +
    (lookup(i, j + 1) * (1 - tx) + lookup(i + 1, j + 1) * tx) * tz
  );
}

export function woodlandCover(x: number, z: number) {
  const broad = value(x + 149, z, 529) * 0.39 + value(z, -x, 157) * 0.37;
  const canopy = broad + value(x, z, 48) * 0.17 + value(x, -z, 14) * 0.07;
  const t = Math.max(0, Math.min(1, (canopy - 0.438) / 0.18));
  return t * t * (3 - 2 * t);
}

function edge(p: number, width: number) {
  return Math.abs(Math.round(p) - p) * width;
}

/** Curved strips of meadow subdivided into different widths by each landowner. */
export function sampleField(x: number, z: number) {
  const warp = (value(x, z, 490) - 0.5) * 306 + (value(z, x, 130) - 0.5) * 22;
  const across = (x * 0.39 + z * 0.921 + warp) / 183;
  const row = Math.floor(across);
  const owner = lookup(row, 93);
  const width = 73 + 158 * owner;
  const along = (x * 0.921 - z * 0.39 + 421 * (value(z, -x, 631) - 0.5)) / width + owner;
  const crop = lookup(Math.floor(along), row);
  return { crop, edgeM: Math.min(edge(across, 183), edge(along, width)) };
}
