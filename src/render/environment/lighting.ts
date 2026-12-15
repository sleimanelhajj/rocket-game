import { Color, DirectionalLight, HemisphereLight, Object3D, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { ATMOSPHERE_CONFIG } from '@/config/atmosphere';
import { sunColorForElevation } from './atmosphere-math';
import { APRON_SHADOW, type EnvironmentConfig } from '@/config/environment';
import { inverseLerp, lerp } from '@/core/math';
import type { GraphicsQualitySettings } from '@/config/graphics';
import type { SkyState } from '@/config/sky-weather';
import { PALETTE } from '../materials/palette';
import { sunDirection } from './sun-direction';
import type { FocusPoint } from './types';

const amber = new Color(0xffb174);
const diffuseCloud = new Color(0xe0e7eb);
const dampGround = new Color(0x919e9f);

/** Share the sun's energy between the direct beam and diffuse sky as the cloud deck closes. */
export function updateDaylight(
  lights: EnvironmentLighting,
  config: EnvironmentConfig,
  graphics: GraphicsQualitySettings,
  state: SkyState,
  seconds: number,
) {
  const { sun, hemi } = lights;
  const { daylight, cloud, elevationDeg, mist, wetness, rain } = state;
  const overcast = cloud * cloud;
  // Broken cloud is the only case with alternating bright and shaded patches.
  // The two slow periods avoid a conspicuous repeating flash.
  const banks = graphics.clouds
    ? cloud * (1 - cloud) * (0.26 + 0.17 * Math.sin(seconds * 0.21) + 0.09 * Math.sin(seconds * 0.49))
    : 0;
  const transmission = (1 - 0.89 * overcast - banks) * (1 - 0.27 * mist);
  sun.color.setRGB(...sunColorForElevation(elevationDeg, ATMOSPHERE_CONFIG), SRGBColorSpace);
  sun.color.lerp(diffuseCloud, 0.62 * overcast);
  sun.intensity = config.lighting.sunIntensity * (0.63 + 0.37 * daylight) * transmission;
  sun.shadow.radius = 1.1 + 1.65 * overcast + 0.3 * (1 - daylight);

  hemi.color
    .setHex(0xc2deff)
    .lerp(amber, 0.3 * (1 - daylight))
    .lerp(diffuseCloud, 0.76 * overcast);
  // Warm rock and grasses bounce light into undersides. Damp ground reflects
  // less diffuse light and the remaining bounce takes on the colour of the sky.
  hemi.groundColor
    .setHex(0xcab990)
    .lerp(amber, 0.58 * (1 - daylight))
    .lerp(dampGround, 0.44 * overcast + 0.34 * wetness);
  const fill = graphics.viewDistance === 'near' ? 1.8 : 1;
  hemi.intensity =
    config.lighting.hemiIntensity * fill * (0.76 + 0.24 * daylight + (1 - transmission) * 0.67 - 0.3 * rain);
}

/** Sun (directional, optional shadows following the focus point) + hemisphere fill light. */
export interface EnvironmentLighting {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  /** Unit vector towards the sun. */
  readonly sunDir: Vector3;
  readonly objects: readonly Object3D[];
  setSurfaceCeiling(heightM: number): void;
  follow(focus: FocusPoint, pad?: FocusPoint): void;
  applyQuality(graphics: GraphicsQualitySettings): void;
  dispose(): void;
}

export function createLighting(
  cfg: EnvironmentConfig,
  graphics: GraphicsQualitySettings,
): EnvironmentLighting {
  const l = cfg.lighting;
  const d = sunDirection(l.sunElevationDeg, l.sunAzimuthDeg);
  const sunDir = new Vector3(d.x, d.y, d.z);

  // Same colour as the haze's sun glow (atmosphere.md §2.1).
  const [r, g, b] = sunColorForElevation(l.sunElevationDeg, ATMOSPHERE_CONFIG);
  const sun = new DirectionalLight(new Color().setRGB(r, g, b, SRGBColorSpace), l.sunIntensity);
  sun.name = 'sun';
  const cam = sun.shadow.camera;

  cam.near = 1;
  cam.far = l.sunDistanceM * 2;
  cam.updateProjectionMatrix();
  sun.shadow.bias = l.shadowBias;
  sun.shadow.normalBias = l.shadowNormalBiasM;

  const hemi = new HemisphereLight(
    new Color(PALETTE.hemiSky),
    new Color(PALETTE.hemiGround),
    l.hemiIntensity,
  );
  hemi.name = 'hemisphere';

  let surfaceCeilingM = Infinity;
  const updateShadows = (): void => {
    // Lowest corner of the sun's orthographic frustum (world Y up, focus at mid-depth).
    const horizontal = Math.hypot(sunDir.x, sunDir.z);
    const bottom = sun.target.position.y - l.sunDistanceM * sunDir.y - cam.top * horizontal;
    const active = sun.castShadow && bottom <= surfaceCeilingM + l.shadowReceiverMarginM;
    const shadow = sun.shadow;
    // Keep live updates for all moving casters in range. Mask stale depth while paused
    // without changing the light count, reallocating the map or recompiling materials.
    shadow.autoUpdate = active;
    shadow.intensity = active ? 1 : 0;
    if (!active) shadow.needsUpdate = false;
  };

  const right = new Vector3();
  const up = new Vector3();
  function stabilizeProjection() {
    const { shadow, target } = sun;
    const size = shadow.mapSize.x;
    const scale = (size * cam.zoom) / (cam.right - cam.left);
    // Project onto the two axes of Three's lookAt camera. Offsetting the frustum
    // keeps the sun and target exact, even at the distant island coordinates.
    right.set(sunDir.z, 0, -sunDir.x).normalize();
    up.crossVectors(sunDir, right);
    const x = target.position.dot(right) * scale;
    const y = target.position.dot(up) * scale;
    cam.setViewOffset(size, size, Math.round(x) - x, y - Math.round(y), size, size);
    shadow.bias = l.shadowBias / cam.zoom;
    shadow.normalBias = l.shadowNormalBiasM / cam.zoom;
  }

  const follow = (focus: FocusPoint, pad?: FocusPoint): void => {
    sun.target.position.set(focus.x, focus.y, focus.z);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, l.sunDistanceM);
    sun.target.updateMatrixWorld();
    const d = pad ? sun.target.position.distanceTo(pad) : Infinity;
    const t = inverseLerp(APRON_SHADOW.innerM, APRON_SHADOW.outerM, d);
    cam.zoom = lerp(APRON_SHADOW.zoom, 1, t * t * (3 - 2 * t));
    if (sun.castShadow) stabilizeProjection();
    updateShadows();
  };

  const applyQuality = (g: GraphicsQualitySettings): void => {
    const range = g.shadowQuality === 'ultra' ? 540 : g.shadowQuality === 'high' ? 380 : l.shadowHalfSizeM;
    cam.left = cam.bottom = -range;
    cam.right = cam.top = range;
    cam.updateProjectionMatrix();
    const skylight = g.viewDistance !== 'near';
    hemi.color.setHex(PALETTE.hemiSky);
    if (skylight) hemi.color.lerp(new Color(ATMOSPHERE_CONFIG.hazeColor), 0.65);
    hemi.groundColor.setHex(PALETTE.hemiGround).multiplyScalar(skylight ? 1.25 : 1);
    hemi.intensity = l.hemiIntensity;
    sun.castShadow = g.shadows;
    updateShadows();
    if (sun.shadow.mapSize.x !== g.shadowMapSize) {
      sun.shadow.mapSize.set(g.shadowMapSize, g.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    if (sun.castShadow) stabilizeProjection();
  };

  follow({ x: 0, y: 0, z: 0 });
  applyQuality(graphics);

  return {
    sun,
    hemi,
    sunDir,
    objects: [sun, sun.target, hemi],
    setSurfaceCeiling(heightM) {
      surfaceCeilingM = heightM;
      updateShadows();
    },
    follow,
    applyQuality,
    dispose() {
      sun.shadow.dispose();
      sun.dispose();
      hemi.dispose();
    },
  };
}
