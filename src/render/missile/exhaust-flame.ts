/**
 * Engine exhaust: bright core + longer plume (additive, HDR so bloom catches it), throttle-driven length,
 * flicker, optional shock diamonds, and a warm engine light. Shared by the GLB and placeholder missile views.
 * Spec: docs/specs/rocket-effects.md §2.1–2.2
 */
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  PointLight,
  type UniformNode,
} from 'three/webgpu';
import {
  abs,
  color,
  dot,
  float,
  mix,
  normalView,
  positionGeometry,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  vec3,
} from 'three/tsl';
import { EFFECTS_CONFIG, EFFECTS_TIERS, type EffectsTierSettings } from '@/config/effects';
import { flameScale } from '@/render/effects/emitters';
import { setEmissiveNode } from '@/render/effects/emissive';

/** 'rocket' = solid booster flame; 'turbofan' = small faint cruise exhaust. */
export type FlameMode = 'rocket' | 'turbofan';

export interface ExhaustFlame {
  /** Origin = nozzle exit; flame extends along local −Z. */
  readonly object: Group;
  update(throttle: number, engineOn: boolean, timeS: number, mode?: FlameMode): void;
  setTier(tier: EffectsTierSettings): void;
  dispose(): void;
}

const RADIAL_SEGMENTS = 16;
const LENGTH_SEGMENTS = 12;
const SHOCK_BANDS = 26;

/** Unit cylinder along −Z from 0 (nozzle, radius 1) to −1 (tip, radius tipRatio). */
function flameGeometry(tipRatio: number): CylinderGeometry {
  return new CylinderGeometry(tipRatio, 1, 1, RADIAL_SEGMENTS, LENGTH_SEGMENTS, true)
    .translate(0, -0.5, 0)
    .rotateX(Math.PI / 2);
}

function flameMaterial(
  hot: number,
  mid: number,
  tail: number,
  intensity: number,
  shock: UniformNode<'float', number> | null,
  power: UniformNode<'float', number>,
): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  // t: 0 at the nozzle → 1 at the tip (geometry space, independent of the length scale)
  const t = positionGeometry.z.negate().clamp(0, 1);
  const grad = mix(mix(color(hot), color(mid), smoothstep(0, 0.35, t)), color(tail), smoothstep(0.35, 1, t));
  const shockBoost = shock
    ? sin(t.mul(SHOCK_BANDS).sub(time.mul(3))).max(0).pow(6).mul(t.oneMinus()).mul(shock).add(1)
    : float(1);
  // Fade toward the tip and at grazing angles so the cylinder reads as a soft volume, not a tube.
  const facing = abs(dot(normalView, positionViewDirection));
  const opacity = pow(t.oneMinus(), 1.4).mul(pow(facing, 1.6)).mul(power);
  // Emissive (premultiplied) so only the flame feeds the bloom pass.
  mat.colorNode = vec3(0);
  setEmissiveNode(mat, grad.mul(intensity).mul(shockBoost).mul(opacity));
  mat.opacityNode = opacity;
  return mat;
}

export function createExhaustFlame(cfg = EFFECTS_CONFIG, tier = EFFECTS_TIERS.medium): ExhaustFlame {
  const f = cfg.flame;
  const shock = uniform(tier.shockDiamonds ? 0.6 : 0);
  const power = uniform(1);
  const coreGeo = flameGeometry(0.15);
  const plumeGeo = flameGeometry(0.35);
  const coreMat = flameMaterial(0xffffff, 0xfff0b0, 0xffa040, f.hdrIntensity, null, power);
  const plumeMat = flameMaterial(0xffe0a0, 0xff7a20, 0xb02000, f.hdrIntensity * 0.45, shock, power);
  const core = new Mesh(coreGeo, coreMat);
  const plume = new Mesh(plumeGeo, plumeMat);
  core.name = 'exhaust_core';
  plume.name = 'exhaust_plume';
  core.renderOrder = plume.renderOrder = 12;

  const light = new PointLight(cfg.light.color, 0, cfg.light.distanceM, 2);
  light.position.z = -0.6;
  light.castShadow = false;

  const object = new Group();
  object.name = 'exhaust_flame';
  object.add(plume, core, light);
  let lightOn = tier.engineLight;
  let shockOn = tier.shockDiamonds;

  return {
    object,
    update(throttle, engineOn, timeS, mode = 'rocket') {
      const cruise = mode === 'turbofan';
      const s = flameScale(throttle, engineOn, f) * (cruise ? f.cruiseLengthScale : 1);
      const rs = cruise ? f.cruiseRadiusScale : 1;
      power.value = cruise ? f.cruisePower : 1;
      shock.value = !cruise && shockOn ? 0.6 : 0;
      object.visible = s > 0;
      if (s <= 0) {
        light.intensity = 0;
        return;
      }
      const flicker =
        1 + f.flickerAmount * (0.6 * Math.sin(timeS * 53) + 0.3 * Math.sin(timeS * 97 + 1.3) + 0.1 * Math.sin(timeS * 211));
      const len = s * flicker;
      core.scale.set(f.coreRadiusM * rs, f.coreRadiusM * rs, f.coreLengthM * len);
      const pr = f.plumeRadiusM * rs * (0.8 + 0.2 * Math.min(1, s));
      plume.scale.set(pr, pr, f.plumeLengthM * len);
      light.intensity = lightOn && !cruise ? cfg.light.intensity * s * flicker : 0;
    },
    setTier(t) {
      shockOn = t.shockDiamonds;
      shock.value = t.shockDiamonds ? 0.6 : 0;
      lightOn = t.engineLight;
      light.visible = t.engineLight;
    },
    dispose() {
      coreGeo.dispose();
      plumeGeo.dispose();
      coreMat.dispose();
      plumeMat.dispose();
      light.dispose();
    },
  };
}
