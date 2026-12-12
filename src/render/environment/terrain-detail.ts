import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import { SURFACE_DETAIL, type DetailNormalMode } from '@/config/terrain-material';

export function terrainDetail(mode: DetailNormalMode) {
  return { pebbleRadiusM: SURFACE_DETAIL.pebbles.radiusM[mode], cliff: mode === 'full' || mode === 'ultra' };
}

/** CPU mirror of the shoreline shader. */
export function sandWetness(heightAboveSeaM: number): number {
  const t = Math.min(1, Math.max(0, heightAboveSeaM / SURFACE_DETAIL.wetSand.dryAtM));
  return 1 - t * t * (3 - 2 * t);
}

/** Warp three octaves of sediment along the face. Integer periods keep the seams continuous. */
export function rockStrata(u: number, v: number): number {
  const x = Math.PI * 2 * u;
  const y = Math.PI * 2 * v;
  const fold = y + 0.12 * Math.sin(x + y) + 0.04 * Math.sin(3 * x - y) + 0.01 * Math.sin(11 * x + 4 * y);
  return 0.5 + 0.25 * Math.sin(5 * fold) + 0.16 * Math.sin(14 * fold + x) + 0.09 * Math.cos(41 * fold - x);
}

export function createStrataTexture(): DataTexture {
  const n = SURFACE_DETAIL.cliffs.texels;
  const bytes = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) bytes[y * n + x] = Math.round(255 * rockStrata(x / n, y / n));
  }
  const map = new DataTexture(bytes, n, n, RedFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}
