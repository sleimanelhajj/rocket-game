import {
  ClampToEdgeWrapping,
  CylinderGeometry,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  RingGeometry,
  UnsignedByteType,
  type Vector3,
} from 'three/webgpu';
import { createRng } from '@/core';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import type { CloudLook } from '@/config/clouds';
import type { EnvironmentConfig } from '@/config/environment';
import type { GraphicsQualitySettings } from '@/config/graphics';
import type { LaunchPad } from '@/sim/world/sandbox-world';
import type { Heightfield } from '@/sim/world/heightfield';
import { createFlatMaterial, createWaterMaterial, type OceanMaterialOptions } from '../materials/material-factory';
import { buildWaterDepthData } from './water-depth';

/** Physical (Preetham) sky drawn at the far plane. Caller disposes geometry/material. */
export function createSky(cfg: EnvironmentConfig, sunDir: Vector3): SkyMesh {
  const sky = new SkyMesh();
  sky.name = 'sky';
  sky.scale.setScalar(cfg.sky.scaleM);
  sky.frustumCulled = false;
  sky.turbidity.value = cfg.sky.turbidity;
  sky.rayleigh.value = cfg.sky.rayleigh;
  sky.mieCoefficient.value = cfg.sky.mieCoefficient;
  sky.mieDirectionalG.value = cfg.sky.mieDirectionalG;
  sky.sunPosition.value.copy(sunDir);
  return sky;
}

/** Applies the cloud uniforms (atmosphere.md §2.6); coverage 0 = clear sky. */
export function applyClouds(sky: SkyMesh, look: CloudLook): void {
  sky.cloudCoverage.value = look.coverage;
  sky.cloudDensity.value = look.density;
  sky.cloudScale.value = look.scale;
  sky.cloudSpeed.value = look.speed;
  sky.cloudElevation.value = look.elevation;
}

export function waterPlaneSizeM(cfg: EnvironmentConfig, graphics: GraphicsQualitySettings): number {
  return graphics.viewDistanceM * cfg.water.planeSizeFactor;
}

/** R8 water-depth texture baked from the heightfield (ocean.md §2.4). Caller disposes. */
export function createWaterDepthTexture(hf: Heightfield, seaLevelM: number, deepAtM: number): DataTexture {
  const n = hf.verticesPerSide;
  const tex = new DataTexture(buildWaterDepthData(hf, seaLevelM, deepAtM), n, n, RedFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.unpackAlignment = 1; // 401-texel rows are not 4-byte aligned
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Water plane at sea level. Follows the focus point in XZ (see environment spec §2.2.3). */
export function createWater(
  cfg: EnvironmentConfig,
  graphics: GraphicsQualitySettings,
  ocean?: OceanMaterialOptions,
): Mesh {
  const size = waterPlaneSizeM(cfg, graphics);
  const geometry = new PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const water = new Mesh(geometry, createWaterMaterial(graphics.waterQuality, ocean));
  water.name = 'water';
  water.position.y = cfg.seaLevelM;
  water.receiveShadow = true;
  return water;
}

const PAD_SEGMENTS = 40;
const PAD_THICKNESS_M = 0.6;
const PAD_RING_WIDTH_FRACTION = 0.12;
const PAD_RING_LIFT_M = 0.03;

/** Concrete disc + painted ring marking the launch area. */
/** Weathered concrete with aggregate, expansion seams and chipped edges, no network asset. */
function paving() {
  const size = 256,
    rng = createRng(342),
    bytes = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size);
    const edge = Math.min(x, y);
    const joint = edge === 0 ? 99 : edge < rng.range(1, 4) ? 38 : 0;
    const stains = 8 * Math.sin(x * 0.048 + y * 0.072) + 4 * Math.cos(y * 0.11 - x * 0.18);
    const v = 202 + stains + rng.range(-16, 18) - joint - (rng.next() < 0.04 ? 37 : 0);
    bytes.set([v, v + 1, v + 4, 255], i * 4);
  }
  const texture = new DataTexture(new Uint8Array(bytes.buffer), size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export function createLaunchPadMarker(pad: LaunchPad, cfg: EnvironmentConfig): Group {
  const group = new Group();
  group.name = 'launch-pad';
  const r = cfg.launchPad.markerRadiusM;
  const top = pad.heightM + cfg.launchPad.markerLiftM;

  const disc = new Mesh(
    new CylinderGeometry(r, r, PAD_THICKNESS_M, PAD_SEGMENTS),
    createFlatMaterial('padConcrete'),
  );
  const map = paving();
  disc.material.map = map;
  disc.material.addEventListener('dispose', () => map.dispose());
  disc.position.set(pad.x, top - PAD_THICKNESS_M / 2, pad.z);
  disc.receiveShadow = true;

  const ringGeometry = new RingGeometry(r * (1 - PAD_RING_WIDTH_FRACTION), r * 0.98, PAD_SEGMENTS);
  ringGeometry.rotateX(-Math.PI / 2);
  const ring = new Mesh(ringGeometry, createFlatMaterial('padMarking'));
  ring.position.set(pad.x, top + PAD_RING_LIFT_M, pad.z);
  ring.receiveShadow = true;

  group.add(disc, ring);
  return group;
}
