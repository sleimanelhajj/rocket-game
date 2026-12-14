/**
 * Wind sway + leaf translucency for vegetation materials. Spec: docs/specs/vegetation.md §3.3–3.4.
 * Vertex colour `sway` (glTF COLOR_0): R = bend weight, G = leaf flutter weight (baked in Blender).
 */
import { MeshStandardNodeMaterial, type Material, type MeshStandardMaterial, type Texture, type Vector3 } from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  dot,
  float,
  max,
  normalViewGeometry,
  positionGeometry,
  positionLocal,
  smoothstep,
  vec4,
  mix,
  positionWorld,
  pow,
  sin,
  texture,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import type { WindConfig } from '@/config/vegetation';

/** CPU mirror of the shader's wind offset (tests + docs). Returns [x, 0, z] metres. */
export function windOffset(
  w: WindConfig,
  x: number,
  z: number,
  swayR: number,
  swayG: number,
  timeS: number,
  ampM: number,
): [number, number, number] {
  if (swayR === 0 && swayG === 0) return [0, 0, 0];
  const len = Math.hypot(w.dirX, w.dirZ);
  const phi = (x + z * 1.3) * w.phasePerM;
  const main = swayR * ampM * (Math.sin(w.omega * timeS + phi) + 0.35 * Math.sin(2.3 * w.omega * timeS + 1.7 * phi));
  const flutter = swayG * w.flutterAmpM * Math.sin(7 * w.omega * timeS + 3 * phi);
  const s = main + flutter;
  return [(w.dirX / len) * s, 0, (w.dirZ / len) * s];
}

export interface VegetationMaterialOptions {
  readonly crownHeight?: number;
  readonly wind: WindConfig;
  /** Main sway amplitude for this model (trees vs grass). */
  readonly ampM: number;
  /** null = no sway attribute on the geometry (no wind). */
  readonly swayItemSize: 3 | 4 | null;
  /** 0 = no translucency. */
  readonly translucency: number;
  readonly sunDir: Vector3;
}

/** Copies the glTF material into a node material with wind, translucency and outward foliage normals. */
export function createVegetationMaterial(src: Material, o: VegetationMaterialOptions): MeshStandardNodeMaterial {
  const s = src as MeshStandardMaterial;
  const m = new MeshStandardNodeMaterial();
  m.name = s.name;
  if (s.color) m.color.copy(s.color);
  m.map = s.map ?? null;
  m.roughness = s.roughness ?? 0.9;
  m.metalness = s.metalness ?? 0;
  m.side = s.side;
  const foliage = (s.alphaTest ?? 0) > 0;
  if (foliage) {
    m.alphaTest = s.alphaTest;
    // foliage cards carry outward "crown" normals: keep them on back faces too (no flip)
    m.normalNode = normalViewGeometry;
  }
  if (o.swayItemSize) {
    const w = o.wind;
    const len = Math.hypot(w.dirX, w.dirZ);
    const sway = attribute('color', o.swayItemSize === 4 ? 'vec4' : 'vec3');
    const phi = positionLocal.x.add(positionLocal.z.mul(1.3)).mul(w.phasePerM);
    const t = time.mul(w.omega);
    const main = sway.x.mul(o.ampM).mul(sin(t.add(phi)).add(sin(t.mul(2.3).add(phi.mul(1.7))).mul(0.35)));
    const flutter = sway.y.mul(w.flutterAmpM).mul(sin(t.mul(7).add(phi.mul(3))));
    m.positionNode = positionLocal.add(vec3(w.dirX / len, 0, w.dirZ / len).mul(main.add(flutter)));
  }
  if (foliage && o.translucency > 0 && m.map) {
    const texel = texture(m.map as Texture, uv());
    const tint = vec3(m.color.r, m.color.g, m.color.b);
    const albedo = texel.rgb.mul(tint);
    if (o.crownHeight) {
      // A cool interior and sunlit tips without adding shadow casters or a second texture.
      const height = smoothstep(0, o.crownHeight, positionGeometry.y);
      const colour = mix(vec3(0.62, 0.76, 0.81), vec3(1.41, 1.36, 1.06), height);
      m.colorNode = vec4(albedo.mul(colour), texel.a);
    }
    const view = positionWorld.sub(cameraPosition).normalize();
    const back = pow(max(float(0), dot(view, uniform(o.sunDir))), 4);
    // Soft sky fill keeps densely packed cards legible in shade.
    m.emissiveNode = albedo.mul(back.mul(o.translucency).add(o.crownHeight ? 0.14 : 0));
  }
  return m;
}
