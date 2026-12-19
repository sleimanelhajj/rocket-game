/**
 * Wind sway + leaf translucency for vegetation materials. Spec: docs/specs/vegetation.md §3.3–3.4.
 * Vertex colour `sway` (glTF COLOR_0): R = bend weight, G = leaf flutter weight, B = canopy exposure (baked in Blender).
 */
import {
  ClampToEdgeWrapping,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  type Material,
  type MeshStandardMaterial,
  type Node,
  type Texture,
  type Vector3,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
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
  vertexStage,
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
  const main =
    swayR * ampM * (Math.sin(w.omega * timeS + phi) + 0.35 * Math.sin(2.3 * w.omega * timeS + 1.7 * phi));
  const flutter = swayG * w.flutterAmpM * Math.sin(7 * w.omega * timeS + 3 * phi);
  const s = main + flutter;
  return [(w.dirX / len) * s, 0, (w.dirZ / len) * s];
}

export interface VegetationMaterialOptions {
  readonly crownHeight?: number;
  readonly standIn?: boolean;
  readonly grass?: boolean;
  readonly wind: WindConfig;
  /** Main sway amplitude for this model (trees vs grass). */
  readonly ampM: number;
  /** null = no sway attribute on the geometry (no wind). */
  readonly swayItemSize: 3 | 4 | null;
  /** 0 = no translucency. */
  readonly translucency: number;
  readonly sunDir: Vector3;
  readonly weather?: Node<'vec3'>;
}

/** Copies the glTF material into a node material with wind, translucency and outward foliage normals. */
export function createVegetationMaterial(src: Material, o: VegetationMaterialOptions) {
  const s = src as MeshStandardMaterial;
  const foliage = (s.alphaTest ?? 0) > 0;
  const m = foliage ? new MeshLambertNodeMaterial() : new MeshStandardNodeMaterial();
  m.name = s.name;
  if (s.color) m.color.copy(s.color);
  m.map = s.map ?? null;
  if (m instanceof MeshStandardNodeMaterial) {
    m.roughness = s.roughness ?? 0.9;
    m.metalness = 0;
    m.normalMap = s.normalMap;
    m.normalScale.copy(s.normalScale);
    m.roughnessMap = s.roughnessMap;
    if (m.map) m.map.anisotropy = 1;
  }
  m.side = s.side;
  if (foliage) {
    m.alphaTest = s.alphaTest;
    // The baked pine cards have a median green of 43/255 sRGB (0.024 linear).
    // Match them to live needles before applying exposure and the root gradient.
    const pine = s.name.includes('pine') || s.name.includes('needles');
    const gain = pine ? (o.standIn ? 7.2 : 4.6) : o.grass ? 3.4 : 3.6;
    m.color.multiplyScalar(gain);
    if (o.standIn && m.map) {
      // Each orthographic bake fills its own image. Repeating the bottom
      // texels across the transparent upper edge leaves dots over the trees.
      m.map.wrapS = m.map.wrapT = ClampToEdgeWrapping;
      if (s.name.startsWith('veg_top_')) {
        // The horizontal crown fills the gap between vertical cards from
        // above. Fade it out at grazing angles before it becomes a thin bar.
        const elevation = cameraPosition.sub(positionWorld).normalize().y;
        m.opacityNode = vertexStage(smoothstep(0.2, 0.53, elevation));
      }
    }
    // foliage cards carry outward "crown" normals: keep them on back faces too (no flip)
    const sky = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const lift = o.grass ? 0.68 : o.standIn ? 0.61 : 0.21;
    m.normalNode = lift > 0 ? mix(normalViewGeometry, sky, lift).normalize() : normalViewGeometry;
  }
  if (o.swayItemSize) {
    const w = o.wind;
    const len = Math.hypot(w.dirX, w.dirZ);
    const sway = attribute('color', o.swayItemSize === 4 ? 'vec4' : 'vec3');
    const phi = positionLocal.x.add(positionLocal.z.mul(1.3)).mul(w.phasePerM);
    const t = (o.weather?.z ?? time).mul(w.omega);
    // A baked crown still moves with the wind, but individual leaf flutter
    // and the secondary branch harmonic no longer resolve at this scale.
    const primary = sway.x.mul(o.ampM).mul(sin(t.add(phi)));
    const secondary = sway.x.mul(o.ampM * 0.35).mul(sin(t.mul(2.3).add(phi.mul(1.7))));
    const flutter = sway.y.mul(w.flutterAmpM).mul(sin(t.mul(7).add(phi.mul(3))));
    const offset = o.standIn ? primary : primary.add(secondary).add(flutter);
    // Darker, denser cloud fronts share the same gust envelope across LODs.
    // Preserve the authored root weights so the trunks stay planted.
    const bend = o.weather ? offset.mul(o.weather.y.mul(0.56).add(0.89)) : offset;
    m.positionNode = positionLocal.add(vec3(w.dirX / len, 0, w.dirZ / len).mul(bend));
  }
  if (foliage && o.translucency > 0 && m.map) {
    const texel = texture(m.map as Texture, uv());
    const tint = vec3(m.color.r, m.color.g, m.color.b);
    const exposure = o.swayItemSize
      ? attribute('color', o.swayItemSize === 4 ? 'vec4' : 'vec3')
          .z.mul(0.83)
          .add(0.34)
      : float(1);
    const damp = o.weather ? o.weather.x.mul(o.grass ? -0.12 : -0.19).add(1) : float(1);
    const albedo = texel.rgb.mul(tint).mul(exposure.mul(damp));
    // Darker roots and sunlit tips keep small cutouts grounded without a second map.
    const height = smoothstep(0, o.crownHeight ?? 0.56, positionGeometry.y);
    const colour = o.grass
      ? mix(vec3(0.69, 0.73, 0.73), vec3(1.55, 1.34, 1.05), height)
      : mix(vec3(0.53, 0.65, 0.78), vec3(1.25, 1.28, 1.08), height);
    m.colorNode = vec4(albedo.mul(colour), texel.a);
    const view = positionWorld.sub(cameraPosition).normalize();
    const back = pow(max(float(0), dot(view, uniform(o.sunDir))), 4);
    // Lambert foliage skips the reflective environment lookup. Add modest sky scatter.
    const direct = o.weather ? float(1).sub(o.weather.y.pow(2).mul(0.87)) : float(1);
    // Interpolate the broad backlight across the distant crown instead of
    // normalising the viewing vector for each layer of overlapping leaves.
    // Open grass picks up more bounced daylight than the shaded canopy.
    const fill = direct.mul(o.grass ? 0.23 : 0.11).add(o.grass ? 0.18 : 0.095);
    const backlight = back.mul(o.translucency).mul(direct).add(fill);
    m.emissiveNode = albedo.mul(o.standIn ? vertexStage(backlight) : backlight);
  }
  return m;
}
