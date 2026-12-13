import { Color, DirectionalLight, HemisphereLight, Object3D, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { ATMOSPHERE_CONFIG } from '@/config/atmosphere';
import { sunColorForElevation } from './atmosphere-math';
import type { EnvironmentConfig } from '@/config/environment';
import type { GraphicsQualitySettings } from '@/config/graphics';
import { PALETTE } from '../materials/palette';
import { sunDirection } from './sun-direction';
import type { FocusPoint } from './types';

/** Sun (directional, optional shadows following the focus point) + hemisphere fill light. */
export interface EnvironmentLighting {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  /** Unit vector towards the sun. */
  readonly sunDir: Vector3;
  readonly objects: readonly Object3D[];
  setSurfaceCeiling(heightM: number): void;
  follow(focus: FocusPoint): void;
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

  const follow = (focus: FocusPoint): void => {
    sun.target.position.set(focus.x, focus.y, focus.z);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, l.sunDistanceM);
    sun.target.updateMatrixWorld();
    updateShadows();
  };

  const applyQuality = (g: GraphicsQualitySettings): void => {
    const range = g.shadowQuality === 'ultra' ? 540 : g.shadowQuality === 'high' ? 380 : l.shadowHalfSizeM;
    cam.left = cam.bottom = -range;
    cam.right = cam.top = range;
    cam.updateProjectionMatrix();
    sun.shadow.normalBias = range > l.shadowHalfSizeM ? 0.16 : l.shadowNormalBiasM;
    const skylight = g.viewDistance !== 'near';
    hemi.color.setHex(PALETTE.hemiSky);
    if (skylight) hemi.color.lerp(new Color(ATMOSPHERE_CONFIG.hazeColor), 0.65);
    hemi.groundColor.setHex(PALETTE.hemiGround).multiplyScalar(skylight ? 1.25 : 1);
    hemi.intensity = l.hemiIntensity * (skylight ? 1.5 : 1);
    sun.castShadow = g.shadows;
    updateShadows();
    if (sun.shadow.mapSize.x !== g.shadowMapSize) {
      sun.shadow.mapSize.set(g.shadowMapSize, g.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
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
