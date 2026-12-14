/** A view-projected sleeve around the existing two flame meshes, including the end-on glow. */
import {
  AdditiveBlending,
  Mesh,
  PlaneGeometry,
  SpriteNodeMaterial,
  Vector3,
  type DataTexture,
} from 'three/webgpu';
import { cameraViewMatrix, float, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { EffectsConfig } from '@/config/effects';
import { setEmissiveNode } from './emissive';
import type { RocketEffectsState } from './rocket-effects';

export function createRadiance(tile: DataTexture, cfg: EffectsConfig['radiance']) {
  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    alphaTest: 1 / 255,
  });
  const axis = uniform(new Vector3());
  const power = uniform(0),
    width = uniform(1),
    phase = uniform(0);
  const path = cameraViewMatrix.mul(vec4(axis, 0)).xy;
  const length = path.length();
  material.scaleNode = vec2(length.add(width), width);
  material.rotationNode = path.y.atan(path.x.add(0.00001));

  // Capsule coordinates measured from the nozzle. Viewed head-on it collapses into a small hot disc.
  const p = uv().sub(0.5);
  const x = p.x.mul(length.add(width)).add(length.mul(0.5));
  const y = p.y.mul(width);
  const u = x.div(length.max(width.mul(0.45))).clamp();
  const noise = texture(tile, vec2(x.mul(0.69).sub(phase), p.y.mul(0.7).add(phase.mul(0.1))));
  const taper = float(1).sub(u.mul(0.66));
  const wobble = noise.b.sub(0.5).mul(u).mul(width).mul(0.38);
  const r = vec2(x.sub(u.mul(length)), y.add(wobble))
    .length()
    .div(width.mul(taper));
  const soft = smoothstep(0.01, 0.48, r).oneMinus().mul(u.oneMinus());
  const hot = smoothstep(0, 0.19, r)
    .oneMinus()
    .mul(smoothstep(0.06, 0.83, u).oneMinus());
  const flicker = noise.r.add(0.52).mul(power);
  const glow = vec3(2.1, 0.43, 0.048)
    .mul(soft)
    .add(vec3(2.1, 1.8, 0.81).mul(hot));
  material.colorNode = vec3(0);
  material.opacityNode = soft.mul(0.89).add(hot).clamp();
  setEmissiveNode(material, glow.mul(flicker));

  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.name = 'exhaust-radiance';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 13;
  let ignitionS = Infinity;
  return {
    mesh,
    launch() {
      ignitionS = 0;
    },
    update(s: RocketEffectsState, dt: number) {
      ignitionS += dt;
      mesh.visible = s.engineOn && s.propulsion !== 'off';
      if (!mesh.visible) return;
      phase.value = (phase.value + dt * 3.8) % 10;
      const flare = Math.exp(-ignitionS / cfg.decayS);
      const cruise = s.propulsion === 'cruise';
      const drive = 0.34 + 0.66 * Math.min(1, Math.max(0, s.throttle));
      const lengthM = cfg.lengthM * drive * (cruise ? 0.49 + 0.51 * flare : 1);
      width.value = cfg.widthM * (0.8 + 0.2 * drive) * (0.76 + 0.24 * flare);
      power.value = drive * ((cruise ? 0.69 : 0.42) + 0.53 * flare);
      axis.value.copy(s.exhaustDir).multiplyScalar(lengthM);
      mesh.position.copy(s.nozzle).addScaledVector(s.exhaustDir, 0.04 + 0.5 * lengthM);
    },
    reset() {
      mesh.visible = false;
      ignitionS = Infinity;
      phase.value = 0;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
