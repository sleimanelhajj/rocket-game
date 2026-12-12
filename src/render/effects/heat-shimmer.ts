/** Local refraction in the presentation pass. See rocket-effects.md §2.12. */
import { Vector3, Vector4, type Camera, type Node } from 'three/webgpu';
import { screenSize, smoothstep, uniform, uv, vec2 } from 'three/tsl';
import { EFFECTS_CONFIG, type EffectsConfig } from '@/config/effects';
import { flameScale } from './emitters';
import type { RocketEffectsState } from './rocket-effects';

export interface HeatState {
  readonly center: Vector3;
  strength: number;
  timeS: number;
}

export function createHeat(): HeatState {
  return { center: new Vector3(), strength: 0, timeS: 0 };
}

export function updateHeat(heat: HeatState, s: RocketEffectsState, dt: number, cfg: EffectsConfig) {
  heat.timeS += dt;
  const power = flameScale(s.throttle, s.engineOn && s.propulsion !== 'off', cfg.flame);
  heat.strength = power * (s.propulsion === 'cruise' ? cfg.shimmer.cruiseScale : 1);
  heat.center.copy(s.nozzle).addScaledVector(s.exhaustDir, cfg.shimmer.offsetM * heat.strength);
}

/** x,y in texture space, z in screen heights, w in metres. Uses the perspective camera's view matrix. */
export function projectHeat(
  center: Vector3,
  strength: number,
  camera: Camera,
  output: Vector4,
  cfg = EFFECTS_CONFIG.shimmer,
) {
  output.set(center.x, center.y, center.z, 1).applyMatrix4(camera.matrixWorldInverse);
  const distance = -output.z;
  if (distance <= 0 || strength <= 0) return output.set(0, 0, 0, 0);
  output.applyMatrix4(camera.projectionMatrix);
  const focal = camera.projectionMatrix.elements[5];
  const radius = Math.min(cfg.maxRadius, (cfg.radiusM * strength * focal) / (2 * distance));
  return output.set(0.5 + (0.5 * output.x) / output.w, 0.5 - (0.5 * output.y) / output.w, radius, distance);
}

/** Reuse the colour lookup. There is no framebuffer copy or additional full-screen pass. */
export function heatDistortion(
  camera: Camera,
  heat: HeatState,
  viewZ: Node<'float'>,
  cfg = EFFECTS_CONFIG.shimmer,
) {
  const disc = uniform(new Vector4());
  const strength = uniform(0);
  const phase = uniform(0);
  const deltaPx = uv().sub(disc.xy).mul(screenSize);
  const radiusPx = disc.z.mul(screenSize.y).max(1);
  const local = deltaPx.div(radiusPx);
  const edge = smoothstep(0, 1, local.length()).oneMinus();
  const behind = viewZ.negate().greaterThan(disc.w).select(1, 0);
  const horizontal = local.y.mul(cfg.waveX).add(phase.mul(cfg.speedX)).sin();
  const vertical = local.x.mul(cfg.waveY).sub(phase.mul(cfg.speedY)).sin();
  const ripple = vec2(horizontal, vertical).mul(strength).mul(edge).mul(behind);
  return {
    coords: uv().add(ripple.div(screenSize)),
    update() {
      camera.updateMatrixWorld();
      projectHeat(heat.center, heat.strength, camera, disc.value, cfg);
      strength.value = disc.value.z > 0 ? heat.strength * cfg.peakPx : 0;
      phase.value = heat.timeS;
    },
  };
}
