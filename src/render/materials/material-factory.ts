import { Color, MeshStandardNodeMaterial, type Node, type Texture } from 'three/webgpu';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import {
  cameraPosition,
  cameraViewMatrix,
  clamp,
  color,
  dot,
  float,
  mix,
  mx_noise_float,
  mx_noise_vec3,
  positionWorld,
  smoothstep,
  texture,
  time,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { WaterDetail, WaterQuality } from '@/config/graphics';
import { OCEAN_CONFIG, OCEAN_DETAIL, surfProfile, type OceanConfig } from '@/config/ocean';
import { prepareWaves } from '../environment/ocean-waves';
import { PALETTE, type PaletteKey } from './palette';

/**
 * Shared material factory. Node materials work on both WebGPU and WebGL2 backends of WebGPURenderer.
 * Callers own the returned material and must dispose() it.
 */

export interface FlatMaterialOptions {
  readonly roughness?: number;
  readonly metalness?: number;
  /** Use derivative (per-face) normals; for meshes without authored flat normals. */
  readonly flatShading?: boolean;
}

const DEFAULT_ROUGHNESS = 0.85;
const DEFAULT_METALNESS = 0;

const resolveColor = (c: number | PaletteKey): number => (typeof c === 'number' ? c : PALETTE[c]);

/** Plain stylized surface in one palette colour. */
export function createFlatMaterial(
  c: number | PaletteKey,
  opts: FlatMaterialOptions = {},
): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  mat.color = new Color(resolveColor(c));
  mat.roughness = opts.roughness ?? DEFAULT_ROUGHNESS;
  mat.metalness = opts.metalness ?? DEFAULT_METALNESS;
  mat.flatShading = opts.flatShading ?? false;
  return mat;
}

const TERRAIN_ROUGHNESS = 0.95;
const FLAT_WATER_ROUGHNESS = 0.35;

/** Low terrain and progressive fallback. */
export function createTerrainMaterial(): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  // Two filtered samples of the same 16 KiB tile. Interpolate a periodic
  // lattice so broad patches don't expose square edges on distant hills.
  const size = 128;
  let seed = 17;
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 24;
  const patches = Uint8Array.from({ length: 16 * 16 }, noise);
  const at = (x: number, y: number) => patches[(y % 16) * 16 + (x % 16)]!;
  const grain = Uint8Array.from({ length: size * size }, (_, i) => {
    const u = (i % size) / 8;
    const v = Math.floor(i / size) / 8;
    const x = Math.floor(u),
      y = Math.floor(v);
    const row = (j: number) => at(x, j) * (1 - (u - x)) + at(x + 1, j) * (u - x);
    return noise() * 0.45 + 0.55 * (row(y) * (1 - (v - y)) + row(y + 1) * (v - y));
  });
  const tile = new DataTexture(grain, size, size, RedFormat);
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.magFilter = LinearFilter;
  tile.minFilter = LinearMipmapLinearFilter;
  tile.generateMipmaps = tile.needsUpdate = true;
  const fine = texture(tile, positionWorld.xz.div(12)).r.mul(0.85).add(0.575);
  const dry = texture(tile, positionWorld.zx.div(157)).r;
  mat.colorNode = mix(vec3(0.39, 0.59, 0.74), vec3(1.62, 1.25, 1.06), dry).mul(fine);
  mat.addEventListener('dispose', () => tile.dispose());
  mat.vertexColors = true;
  mat.roughness = TERRAIN_ROUGHNESS;
  mat.metalness = 0;
  return mat;
}

/** What the animated ocean needs beyond the quality flag. Spec: docs/specs/ocean.md */
export interface OceanMaterialOptions {
  /** Player water option; picks waves/chop/foam (OCEAN_DETAIL). */
  readonly detail: WaterDetail;
  /** R8 water depth bake (buildWaterDepthData), verticesPerSide² texels covering the map. */
  readonly depthTexture: Texture;
  readonly depthTexels: number;
  readonly mapHalfExtentM: number | Node<'float'>;
  /** sRGB colour mirrored at grazing angles (atmosphere haze / sky horizon). */
  readonly skyColor: number;
  readonly horizon?: Node<'vec3'>;
  /** Current rain, wind and daylight, independent of water geometry. */
  readonly weather?: Node<'vec3'>;
  readonly cfg?: OceanConfig;
}

type N1 = Node<'float'>;

/** Analytic slope (∂h/∂x, ∂h/∂z) of the sum of sines, faded with distance. */
function waveSlopeNode(cfg: OceanConfig, waveCount: number, chopOctaves: number): { dx: N1; dz: N1 } {
  const waves = prepareWaves(cfg.waves.slice(0, waveCount), cfg.gravityMps2);
  let dx: N1 = float(0);
  let dz: N1 = float(0);
  for (const w of waves) {
    const ph = positionWorld.x
      .mul(w.k * w.dirX)
      .add(positionWorld.z.mul(w.k * w.dirZ))
      .sub(time.mul(w.omega));
    const c = ph.cos().mul(w.amplitudeM * w.k);
    dx = dx.add(c.mul(w.dirX));
    dz = dz.add(c.mul(w.dirZ));
  }
  for (const c of cfg.chop.slice(0, chopOctaves)) {
    const n = mx_noise_vec3(
      vec3(positionWorld.x.div(c.scaleM), positionWorld.z.div(c.scaleM), time.mul(c.speed)),
    );
    dx = dx.add(n.x.mul(c.strength));
    dz = dz.add(n.y.mul(c.strength));
  }
  const dist = positionWorld.sub(cameraPosition).length();
  const fade = float(1)
    .sub(smoothstep(cfg.fadeStartM, cfg.fadeEndM, dist))
    .max(cfg.farSlopeKeep);
  return { dx: dx.mul(fade), dz: dz.mul(fade) };
}

/** Shore foam amount in [0,1] from water depth (m): moving bands broken up by noise. */
function foamNode(cfg: OceanConfig, depthM: N1, width: number, outer: number): N1 {
  const shore = float(1).sub(smoothstep(0, cfg.foamDepthM * width, depthM));
  const bands = depthM
    .mul(cfg.foamBandsPerM * 2 * Math.PI)
    .add(time.mul(cfg.foamSpeed))
    .sin()
    .mul(0.5)
    .add(0.5);
  const p = vec3(
    positionWorld.x.mul(cfg.foamNoiseScale),
    positionWorld.z.mul(cfg.foamNoiseScale),
    time.mul(0.15),
  );
  const noise = mx_noise_float(p).mul(0.5).add(0.5);
  const streaks = smoothstep(0.5, 0.85, bands.mul(noise).mul(1.7));
  const wash = shore.pow(3).add(shore.mul(streaks));
  if (!outer) return clamp(wash, 0, 1).mul(cfg.foamStrength);
  const offset = depthM
    .div(cfg.foamDepthM * width)
    .sub(0.65)
    .abs();
  const line = float(1)
    .sub(smoothstep(0, 0.27, offset))
    .mul(noise)
    .mul(outer);
  return clamp(wash.add(line), 0, 1).mul(cfg.foamStrength);
}

function createOceanMaterial(o: OceanMaterialOptions): MeshStandardNodeMaterial {
  const cfg = o.cfg ?? OCEAN_CONFIG;
  const tierCfg = OCEAN_DETAIL[o.detail];
  const mat = new MeshStandardNodeMaterial();
  mat.metalness = 0;
  // Depth bake: texel k sits at vertex k → map world to texel centres.
  const n = o.depthTexels;
  const toUv = (c: N1) =>
    c
      .add(o.mapHalfExtentM)
      .div(float(2).mul(o.mapHalfExtentM))
      .mul((n - 1) / n)
      .add(0.5 / n);
  const depthM = texture(o.depthTexture, vec2(toUv(positionWorld.x), toUv(positionWorld.z))).r.mul(
    cfg.deepAtM,
  );
  const { outer, shelfM } = surfProfile(o.detail, cfg);
  const bank = mx_noise_float(vec3(positionWorld.x.mul(0.049), positionWorld.z.mul(0.049), 0.53));
  const ribbons = mx_noise_float(vec3(positionWorld.x.mul(0.0021), positionWorld.z.mul(0.0036), 0.12));
  const lagoon = mix(color(0x5d7760), color(cfg.shallowColor), bank.mul(0.44).add(0.56));
  const water = mix(
    mix(lagoon, color(cfg.midColor), smoothstep(0, shelfM, depthM.add(bank.mul(0.47)))),
    color(cfg.deepColor),
    smoothstep(shelfM, cfg.deepAtM, depthM),
  );
  const { dx, dz } = waveSlopeNode(cfg, tierCfg.waveCount, tierCfg.chopOctaves);
  const breeze = o.weather ? o.weather.y.mul(0.64).add(0.83) : float(1);
  const nWorld = vec3(dx.negate().mul(breeze), 1, dz.negate().mul(breeze)).normalize();
  mat.normalNode = cameraViewMatrix.mul(vec4(nWorld, 0)).xyz.normalize();
  const view = cameraPosition.sub(positionWorld).normalize();
  const fresnel = float(cfg.fresnelF0).add(
    float(1 - cfg.fresnelF0).mul(float(1).sub(dot(nWorld, view).max(0)).pow(5)),
  );
  const surf = tierCfg.foam ? foamNode(cfg, depthM, tierCfg.foamWidth, outer) : float(0);
  const foam = surf.mul(smoothstep(-0.42, 0.7, bank)).mul(0.38);
  const reflectance = fresnel.mul(0.53).add(0.035);
  const shallows = water.mul(ribbons.mul(0.22).add(1));
  mat.colorNode = mix(shallows.mul(float(1).sub(reflectance)), vec3(0.79, 0.88, 0.84), foam);
  // Rain broadens the reflected point light. The horizon follows the same
  // linear sky colour as distant terrain, without updating a second probe.
  const roughness = o.weather ? o.weather.x.mul(0.11).add(tierCfg.roughness) : float(tierCfg.roughness);
  mat.roughnessNode = mix(roughness, float(cfg.foamRoughness), foam);
  const openSky = o.weather ? color(0x315968).mul(o.weather.z.mul(0.5).add(0.5)) : color(0x315968);
  const reflection = mix(
    openSky,
    o.horizon ?? color(o.skyColor),
    nWorld.z.mul(0.52).add(0.34).clamp(0.12, 0.66),
  );
  mat.emissiveNode = reflection.mul(reflectance.mul(cfg.skyReflection)).mul(float(1).sub(foam));
  return mat;
}

/** Sea surface. 'flat' = one plain colour (cheap, low tier); 'animated' needs `ocean` (else falls back to flat). */
export function createWaterMaterial(
  quality: WaterQuality,
  ocean?: OceanMaterialOptions,
): MeshStandardNodeMaterial {
  if (quality === 'animated' && ocean) return createOceanMaterial(ocean);
  const mat = new MeshStandardNodeMaterial();
  mat.roughness = FLAT_WATER_ROUGHNESS;
  mat.metalness = 0;
  mat.color = new Color(PALETTE.waterDeep);
  return mat;
}
