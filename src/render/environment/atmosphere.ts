/**
 * Aerial-perspective haze as a scene fog node (TSL mirror of atmosphere-math.ts hazeFactor).
 * Spec: docs/specs/atmosphere.md §2.
 */
import { Color, SRGBColorSpace, type Node, type Vector3 } from 'three/webgpu';
import {
  cameraPosition,
  color,
  dot,
  exp,
  float,
  fog,
  mix,
  positionWorld,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import type { AtmosphereConfig } from '@/config/atmosphere';
import type { Rgb } from './atmosphere-math';

export interface AtmosphereFog {
  /** Assign to `scene.fogNode`. */
  readonly node: Node;
  setViewDistance(m: number): void;
  /** Multiplier on densityPerM (atmosphere.md §2.2). */
  setDensityScale(s: number): void;
  setDetail(valley: boolean, glare: boolean): void;
}

export function createAtmosphereFog(
  cfg: AtmosphereConfig,
  sunDir: Vector3,
  sunColorSrgb: Rgb,
  viewDistanceM: number,
): AtmosphereFog {
  const viewDistance = uniform(viewDistanceM);
  const densityScale = uniform(1);
  const toCam = positionWorld.sub(cameraPosition);
  const d = toCam.length();
  const hAvg = cameraPosition.y.add(positionWorld.y).mul(0.5).max(0);
  const valleyDensity = uniform(0);
  const glareStrength = uniform(0);
  const rise = cameraPosition.y.sub(positionWorld.y).abs().div(cfg.valley.riseM).add(1);
  const valley = valleyDensity.mul(exp(positionWorld.y.max(0).div(-cfg.valley.heightM))).div(rise);
  const optical = d.mul(
    densityScale
      .mul(cfg.densityPerM)
      .mul(exp(hAvg.div(-cfg.scaleHeightM)))
      .add(valley),
  );
  const scatter = float(1).sub(exp(optical.negate())).min(cfg.maxHaze);
  const factor = scatter.max(smoothstep(viewDistance.mul(cfg.fadeStartFraction), viewDistance, d));
  const sunColor = new Color().setRGB(sunColorSrgb[0], sunColorSrgb[1], sunColorSrgb[2], SRGBColorSpace);
  const facing = dot(toCam.normalize(), vec3(sunDir.x, sunDir.y, sunDir.z)).max(0);
  const glow = facing
    .pow(cfg.sunGlowExponent)
    .mul(cfg.sunGlow)
    .add(facing.pow(cfg.glare.exponent).mul(glareStrength));
  const hazeColor = mix(color(cfg.hazeColor), color(sunColor), glow);
  return {
    node: fog(hazeColor, factor),
    setDetail(valley, glare) {
      valleyDensity.value = valley ? cfg.valley.densityPerM : 0;
      glareStrength.value = glare ? cfg.glare.strength : 0;
    },
    setViewDistance(m) {
      viewDistance.value = m;
    },
    setDensityScale(s) {
      densityScale.value = s;
    },
  };
}
