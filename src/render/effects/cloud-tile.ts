import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { createRng, lerp } from '@/core';
import { EFFECTS_CONFIG } from '@/config/effects';

/** Bake periodic turbulence and its light-facing gradient once. No per-pixel noise loops. */
export function cloudTile() {
  const n = EFFECTS_CONFIG.groundImpact.noiseSize;
  const rng = createRng(773);
  const field = new Float32Array(n * n);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let cells = 4, gain = 0.52; cells <= n; cells *= 2, gain *= 0.6) {
    const grid = Float32Array.from({ length: cells * cells }, () => rng.next() - 0.5);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    for (let i = 0; i < field.length; i++) {
      const x = ((i % n) * cells) / n;
      const y = (Math.floor(i / n) * cells) / n;
      const u = Math.floor(x),
        v = Math.floor(y);
      const f = smooth(x - u);
      const a = lerp(at(u, v), at(u + 1, v), f);
      const b = lerp(at(u, v + 1), at(u + 1, v + 1), f);
      field[i] = field[i]! + gain * lerp(a, b, smooth(y - v));
    }
  }
  const bytes = new Uint8ClampedArray(n * n * 4);
  const sample = (x: number, y: number) => field[((y + n) % n) * n + ((x + n) % n)]!;
  for (let i = 0; i < field.length; i++) {
    const x = i % n,
      y = Math.floor(i / n);
    bytes[4 * i] = 255 * (0.5 + field[i]!);
    bytes[4 * i + 1] = 128 + 880 * (sample(x + 1, y - 1) - sample(x - 1, y + 1));
    bytes[4 * i + 2] = 255 * (0.5 + sample(x + 43, y + 51));
    bytes[4 * i + 3] = 255;
  }
  const tile = new DataTexture(new Uint8Array(bytes.buffer), n, n);
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.generateMipmaps = true;
  tile.magFilter = LinearFilter;
  tile.minFilter = LinearMipmapLinearFilter;
  tile.needsUpdate = true;
  return tile;
}
