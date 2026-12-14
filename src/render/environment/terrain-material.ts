/**
 * Textured terrain: geometry with splat weights + TSL material blending CC0 photo textures.
 * Spec: docs/specs/terrain-material.md. Low tier / missing textures → vertex-colour look (terrain-mesh.ts).
 */
import {
  BufferAttribute,
  BufferGeometry,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Node,
  type Texture,
} from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  dot,
  float,
  mix,
  mx_noise_float,
  normalWorldGeometry,
  positionWorld,
  pow,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  TERRAIN_LAYERS,
  SURFACE_DETAIL,
  type DetailNormalMode,
  type TerrainLayer,
  type TerrainMaterialConfig,
} from '@/config/terrain-material';
import { imageMeanLuma } from './texture-stats';
import { createStrataTexture, terrainDetail } from './terrain-detail';
import { antiTiledSample } from './terrain-anti-tiling';
import type { Heightfield } from '@/sim/world/heightfield';
import type { TerrainMasks } from '@/sim/world/terrain-masks';
import { buildSmoothTerrainGeometryData, type TerrainRegion } from './terrain-smooth-geometry';

export type LayerTextures = Readonly<Record<TerrainLayer, Texture>>;
/** Colour maps (required) + OpenGL tangent-space normal maps (optional; null = no detail normals). */
export interface TerrainTextures {
  readonly color: LayerTextures;
  /** Mean luma of each colour texture, measured once at load (normalises the macro variation). */
  readonly colorLuma: Readonly<Record<TerrainLayer, number>>;
  readonly normal: LayerTextures | null;
}

const ANISOTROPY = 8;
const TERRAIN_ROUGHNESS = 0.95;
const TRIPLANAR_SHARPNESS = 4;

export function createSmoothTerrainGeometry(
  hf: Heightfield,
  stride: number,
  seaLevelM: number,
  layers: TerrainMaterialConfig,
  region?: TerrainRegion,
  skirtM?: number,
  masks?: TerrainMasks | null,
): BufferGeometry {
  const d = buildSmoothTerrainGeometryData(hf, {
    stride,
    seaLevelM,
    layers,
    masks: masks ?? null,
    ...(region ? { region } : {}),
    ...(skirtM ? { skirtM } : {}),
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new BufferAttribute(d.normals, 3));
  g.setAttribute('splat', new BufferAttribute(d.splat, 4));
  g.setIndex(new BufferAttribute(d.indices, 1));
  g.computeBoundingSphere();
  return g;
}

type Loader = Pick<TextureLoader, 'loadAsync'>;

async function loadLayerSet(
  urls: Readonly<Record<TerrainLayer, string>>,
  isColor: boolean,
  loader: Loader,
): Promise<LayerTextures> {
  const loaded = await Promise.all(TERRAIN_LAYERS.map((l) => loader.loadAsync(urls[l])));
  const out = {} as Record<TerrainLayer, Texture>;
  TERRAIN_LAYERS.forEach((l, k) => {
    const t = loaded[k]!;
    t.wrapS = t.wrapT = RepeatWrapping;
    if (isColor) t.colorSpace = SRGBColorSpace; // normal maps stay raw data (NoColorSpace)
    t.anisotropy = ANISOTROPY;
    out[l] = t;
  });
  return out;
}

/** Loads all layer textures; resolves null if a colour map fails (caller falls back to vertex colours). */
export async function loadTerrainTextures(
  layers: TerrainMaterialConfig,
  loader: Loader = new TextureLoader(),
): Promise<TerrainTextures | null> {
  const [color, normal] = await Promise.allSettled([
    loadLayerSet(layers.textureUrls, true, loader),
    loadLayerSet(layers.normalUrls, false, loader),
  ]);
  if (color.status === 'rejected') {
    console.warn('Terrain textures unavailable, using vertex colours:', color.reason);
    if (normal.status === 'fulfilled') Object.values(normal.value).forEach((t) => t.dispose());
    return null;
  }
  if (normal.status === 'rejected') console.warn('Terrain normal maps unavailable, no detail normals:', normal.reason);
  const colorLuma = {} as Record<TerrainLayer, number>;
  for (const l of TERRAIN_LAYERS) colorLuma[l] = imageMeanLuma(color.value[l].image);
  return { color: color.value, colorLuma, normal: normal.status === 'fulfilled' ? normal.value : null };
}

export function disposeTerrainTextures(tex: TerrainTextures): void {
  Object.values(tex.color).forEach((t) => t.dispose());
  if (tex.normal) Object.values(tex.normal).forEach((t) => t.dispose());
}

type V3 = Node<'vec3'>;

/** Triplanar blend weights from the geometric normal (same for colour and detail normals). */
function triplanarWeights(): { bw: V3; sum: Node<'float'> } {
  const bw = pow(abs(normalWorldGeometry), vec3(TRIPLANAR_SHARPNESS));
  return { bw, sum: bw.x.add(bw.y).add(bw.z) };
}

/**
 * World-space detail-normal offset (UDN, see detail-normal.ts): planar layers add (t.x, 0, t.y);
 * rock is triplanar (Golus). Mixed by splat weights, faded with distance, added to the geometric normal.
 */
function detailNormalNode(nrm: LayerTextures, layers: TerrainMaterialConfig, mode: DetailNormalMode, w: Node<'vec4'>): V3 {
  const xz = positionWorld.xz;
  const tn = (t: Texture, uv: Node<'vec2'>) => texture(t, uv).xyz.mul(2).sub(1);
  const planar = (l: TerrainLayer) => {
    const t = tn(nrm[l], xz.div(layers.tileSizeM[l]));
    return vec3(t.x, 0, t.y).mul(layers.normalStrength[l]);
  };
  let offset = mode === 'lite' ? planar('grass').mul(w.y).add(planar('rock').mul(w.z)) : fullDetailOffset(nrm, layers, planar, w);
  if (mode === 'ultra') offset = offset.add(microOffset(nrm, layers, w));
  const dist = positionWorld.sub(cameraPosition).length();
  const fade = float(1).sub(smoothstep(layers.normalFadeStartM, layers.normalFadeEndM, dist));
  const world = normalWorldGeometry.add(offset.mul(fade)).normalize();
  return cameraViewMatrix.mul(vec4(world, 0)).xyz.normalize();
}

/** Close-range micro octave: the same maps at a finer tile, faded out quickly (ultra only). */
function microOffset(nrm: LayerTextures, layers: TerrainMaterialConfig, w: Node<'vec4'>): V3 {
  const m = layers.microNormal;
  const micro = (l: TerrainLayer) => {
    const t = texture(nrm[l], positionWorld.xz.div(layers.tileSizeM[l] / m.tileDivisor)).xyz.mul(2).sub(1);
    return vec3(t.x, 0, t.y);
  };
  const near = float(1).sub(smoothstep(0, m.fadeEndM, positionWorld.sub(cameraPosition).length()));
  return micro('sand').mul(w.x).add(micro('grass').mul(w.y)).add(micro('rock').mul(w.z)).mul(near.mul(m.strength));
}

/** All four layers; rock triplanar (Golus UDN). */
function fullDetailOffset(nrm: LayerTextures, layers: TerrainMaterialConfig, planar: (l: TerrainLayer) => V3, w: Node<'vec4'>): V3 {
  const xz = positionWorld.xz;
  const tn = (t: Texture, uv: Node<'vec2'>) => texture(t, uv).xyz.mul(2).sub(1);
  const rt = layers.tileSizeM.rock;
  const { bw, sum } = triplanarWeights();
  const tx = tn(nrm.rock, positionWorld.zy.div(rt));
  const ty = tn(nrm.rock, xz.div(rt));
  const tz = tn(nrm.rock, positionWorld.xy.div(rt));
  const side = vec3(0, tx.y, tx.x).mul(bw.x).add(vec3(tz.x, tz.y, 0).mul(bw.z));
  const top = vec3(ty.x, 0, ty.y).mul(bw.y);
  const rock = side.mul(SURFACE_DETAIL.cliffs.normalStrength).add(top.mul(layers.normalStrength.rock)).div(sum);
  return planar('sand').mul(w.x).add(planar('grass').mul(w.y)).add(rock.mul(w.z)).add(planar('snow').mul(w.w));
}

/** Let brighter grain and outcrops break through a mixed surface. No extra texture fetches.
 * Squaring the positive weights tightens wide transitions on the coarser island grid. */
function surfaceMix(sand: V3, grass: V3, rock: V3, snow: V3) {
  const splat = attribute('splat', 'vec4');
  const detail = vec4(sand.g, grass.g, rock.g, snow.g).add(0.17);
  const weights = splat.mul(splat).mul(detail);
  return weights.div(dot(weights, vec4(1)).max(0.0001));
}

/** Texture both side projections as one strata layer, preserving the original top projection. */
function cliffRock(mat: MeshStandardNodeMaterial, map: Texture, tileM: number, bw: V3, mode: DetailNormalMode): V3 {
  const side = texture(map, positionWorld.zy.div(tileM)).rgb.mul(bw.x)
    .add(texture(map, positionWorld.xy.div(tileM)).rgb.mul(bw.z));
  if (!terrainDetail(mode).cliff) return side;
  const c = SURFACE_DETAIL.cliffs;
  const strata = createStrataTexture();
  mat.addEventListener('dispose', () => strata.dispose());
  const uv = vec2(positionWorld.x.add(positionWorld.z).div(c.widthM), positionWorld.y.div(c.heightM));
  return side.mul(texture(strata, uv).r.mul(2 * c.contrast).add(1 - c.contrast));
}

export function createTexturedTerrainMaterial(
  textures: TerrainTextures,
  layers: TerrainMaterialConfig,
  seaLevelM: number,
  seaFloorM: number,
  normalMode: DetailNormalMode = 'full',
  grassVariation = 0,
  antiTiling = false,
  weather?: V3,
): MeshStandardNodeMaterial {
  const tex = textures.color;
  const mat = new MeshStandardNodeMaterial();
  const at = antiTiling ? layers.antiTiling : null;
  const xz = positionWorld.xz;
  const third = vec3(1 / 3);
  // Large-scale brightness variation, normalised by the texture's own average (measured at load) so it never darkens overall.
  const macro = (l: TerrainLayer, tile: number) => {
    const luma = dot(texture(tex[l], xz.div(tile / layers.macroScale)).rgb, third);
    return mix(float(1), luma.div(Math.max(0.01, textures.colorLuma[l])), layers.macroStrength);
  };
  const tint = (l: TerrainLayer) => {
    const [r, g, b] = layers.tint[l];
    return vec3(float(r), float(g), float(b));
  };
  const planar = (l: TerrainLayer) =>
    antiTiledSample(tex[l], xz.div(layers.tileSizeM[l]), at).mul(macro(l, layers.tileSizeM[l])).mul(tint(l));
  // Dry irregular pastures form breaks in the deep green grass on medium and above.
  const [vr, vg, vb] = layers.grassVariationTint;
  const pasture = mx_noise_float(xz.div(layers.grassVariationScaleM));
  const grassPatch = smoothstep(-0.24, 0.32, pasture)
    .mul(grassVariation);
  const grass =
    grassVariation > 0 ? planar('grass').mul(mix(vec3(1), vec3(vr, vg, vb), grassPatch)) : planar('grass');
  // Rock: triplanar so cliffs don't smear
  const rt = layers.tileSizeM.rock;
  const { bw, sum: bsum } = triplanarWeights();
  const rock = cliffRock(mat, tex.rock, rt, bw, normalMode)
    .add(antiTiledSample(tex.rock, xz.div(rt), at).mul(bw.y))
    .div(bsum)
    .mul(macro('rock', rt))
    .mul(tint('rock'));
  const wet = SURFACE_DETAIL.wetSand;
  const wetness = float(1).sub(smoothstep(0, wet.dryAtM, positionWorld.y.sub(seaLevelM)));
  const sand = planar('sand').mul(mix(float(1), float(wet.diffuse), wetness));
  const snow = planar('snow');
  const w = surfaceMix(sand, grass, rock, snow);
  const albedo = sand.mul(w.x).add(grass.mul(w.y)).add(rock.mul(w.z)).add(snow.mul(w.w));
  const depth = clamp(
    positionWorld.y
      .sub(seaLevelM)
      .negate()
      .div(seaLevelM - seaFloorM),
    0,
    1,
  );
  const rain = weather ? weather.x.mul(float(1).sub(w.w)) : float(0);
  // Broad moving pockets of shade across the hills. The medium path skips the extra noise.
  let shade: Node<'float'> = float(1);
  if (weather && (normalMode === 'full' || normalMode === 'ultra')) {
    const shadowUV = xz.div(310).sub(vec2(0.016, 0.012).mul(weather.z));
    const coverage = smoothstep(-0.21, 0.28, mx_noise_float(shadowUV));
    shade = shade.sub(coverage.mul(weather.y).mul(0.36));
  }
  mat.colorNode = albedo
    .mul(mix(float(1), float(1 - layers.underwaterDarken), depth))
    .mul(shade)
    .mul(mix(float(1), float(0.61), rain));
  if (textures.normal && normalMode !== 'off')
    mat.normalNode = detailNormalNode(textures.normal, layers, normalMode, w);
  const dry = mix(float(TERRAIN_ROUGHNESS), float(SURFACE_DETAIL.stoneRoughness), w.z);
  const shore = mix(dry, float(wet.roughness), wetness.mul(w.x));
  mat.roughnessNode = mix(shore, float(0.36), rain.mul(float(1).sub(w.y.mul(0.58))));
  mat.metalness = 0;
  return mat;
}
