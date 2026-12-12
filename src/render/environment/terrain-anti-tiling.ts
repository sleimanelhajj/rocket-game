/**
 * Texture anti-tiling: a second sample of the same texture, rotated and rescaled, blended in by low-frequency noise,
 * so the photo textures stop showing a visible grid. Spec: docs/specs/terrain-material.md rule 11.
 */
import type { Node, Texture } from 'three/webgpu';
import { mix, mx_noise_float, smoothstep, texture, vec2 } from 'three/tsl';
import type { TerrainMaterialConfig } from '@/config/terrain-material';

type AntiTiling = TerrainMaterialConfig['antiTiling'];

/** CPU mirror of the second sample's UV (tests + docs). */
export function antiTileUv(u: number, v: number, at: AntiTiling): [number, number] {
  const r = (at.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r) * at.scale;
  const s = Math.sin(r) * at.scale;
  return [c * u - s * v + at.offset[0], s * u + c * v + at.offset[1]];
}

/** RGB of `t` at `uv` with anti-tiling (or a plain sample when `at` is null). */
export function antiTiledSample(t: Texture, uv: Node<'vec2'>, at: AntiTiling | null): Node<'vec3'> {
  const a = texture(t, uv).rgb;
  if (!at) return a;
  const r = (at.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r) * at.scale;
  const s = Math.sin(r) * at.scale;
  const uv2 = vec2(uv.x.mul(c).sub(uv.y.mul(s)).add(at.offset[0]), uv.x.mul(s).add(uv.y.mul(c)).add(at.offset[1]));
  const n = mx_noise_float(uv.div(at.noiseTiles)).mul(0.5).add(0.5);
  return mix(a, texture(t, uv2).rgb, smoothstep(at.blendLow, at.blendHigh, n));
}
