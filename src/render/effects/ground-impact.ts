/** One instanced, depth-tested layer for Distance Run ground hits. Spec: rocket-effects.md §2.13. */
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Mesh,
  PlaneGeometry,
  SpriteNodeMaterial,
  Vector3,
} from 'three/webgpu';
import {
  float,
  instancedBufferAttribute,
  mix,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { clamp, type Rng } from '@/core';
import { cloudTile } from './cloud-tile';
import { createPlumeAtlas, plumeFrame, PLUME_COLUMNS } from './plume-atlas';
import { setEmissiveNode } from './emissive';
import {
  createBillows,
  dustHeight,
  IMPACT_COUNT,
  sampleBillows,
  type secondaryPulse,
} from './impact-billows';
import type { Point3 } from './emitters';

export function createGroundImpact() {
  const tile = cloudTile();
  const time = uniform(0);
  const upY = uniform(1);
  const floor = uniform(0);
  const atlas = createPlumeAtlas();
  const transforms = new InstancedBufferAttribute(new Float32Array(IMPACT_COUNT * 4), 4).setUsage(
    DynamicDrawUsage,
  );
  const bounds = new InstancedBufferAttribute(new Float32Array(4 * IMPACT_COUNT), 4).setUsage(
    DynamicDrawUsage,
  );
  const tint = new InstancedBufferAttribute(new Float32Array(4 * IMPACT_COUNT), 4).setUsage(DynamicDrawUsage);
  const shape = instancedBufferAttribute(bounds, 'vec4' as const);
  const data = instancedBufferAttribute(tint, 'vec4' as const);
  const [heat, alpha, seed, dust] = [data.x, data.y, data.z, data.w];
  // Fully transparent corners must not overwrite the normal buffer used by GTAO.
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, alphaTest: 1 / 255 });
  material.positionNode = shape.xyz;
  const transform = instancedBufferAttribute(transforms, 'vec4' as const);
  const height = transform.x;
  material.scaleNode = vec2(shape.w, height);
  material.rotationNode = transform.y;

  // R = coverage, G = directional light and B = internal heat. Both light fields
  // are coverage weighted, so transparent gaps survive adjacent-frame interpolation.
  const frame = transform.z;
  const cell = frame.floor();
  const next = frame.ceil();
  const index = vec2(cell.mod(PLUME_COLUMNS), cell.div(PLUME_COLUMNS).floor());
  const adjacent = vec2(next.mod(PLUME_COLUMNS), next.div(PLUME_COLUMNS).floor());
  const p = uv().sub(0.5).mul(2);
  const st = p
    .mul(0.52)
    .add(vec2(seed, seed.mul(3.7)))
    .sub(vec2(0, time.mul(0.19)));
  const coarse = texture(tile, st);
  const fine = texture(tile, st.mul(2.7).add(coarse.rb.mul(0.35)).add(time.mul(0.21)));
  const folds = coarse.r.sub(0.5).add(fine.b.sub(0.5).mul(0.45));
  const radius = p.length();
  const fleck = transform.w.max(0);
  const strand = transform.w.negate().max(0);
  const turbulence = coarse.rb.sub(0.5).add(fine.rb.sub(0.5).mul(0.31));
  const phase = p.x.mul(4.1).add(seed.mul(28)).sub(time.mul(3.9));
  const curl = vec2(phase.mul(0.6).cos(), phase.sin()).mul(strand.mul(0.097));
  const warp = turbulence.mul(dust.mul(0.19).add(0.155).add(strand.mul(0.18)));
  const warped = uv().add(warp).add(curl).clamp(0.01, 0.99);
  const sprite = vec2(warped.x, warped.y.oneMinus());
  const first = atlas.sheet.sample(sprite.add(index).div(PLUME_COLUMNS));
  const second = atlas.sheet.sample(sprite.add(adjacent).div(PLUME_COLUMNS));
  const baked = mix(first.rgb, second.rgb, frame.fract());
  const fallback = smoothstep(0.32, 0.93, radius.sub(folds.mul(0.75))).oneMinus();
  const unpack = baked.gb.div(baked.r.max(0.035)).clamp();
  const shade = mix(coarse.g, unpack.x, atlas.active);
  const inner = mix(coarse.r, unpack.y, atlas.active);
  const coverage = mix(fallback, baked.r, atlas.active);
  const mask = smoothstep(0.05, 0.91, radius).oneMinus();
  const open = smoothstep(0.13, 0.81, time.add(seed.mul(0.19))).mul(strand);
  const wear = smoothstep(0.66, 1.65, time).max(dust).max(open);
  const fray = smoothstep(0.15, 0.84, inner.add(folds.mul(1.19)));
  const density = coverage.mul(mix(float(1), fray, wear)).mul(smoothstep(0.7, 1, radius).oneMinus());
  const dy = p.y.mul(height).mul(transform.y.cos()).add(p.x.mul(shape.w).mul(transform.y.sin()));
  const clearance = shape.y.sub(floor).add(dy.mul(0.5).mul(upY));
  const base = smoothstep(0, height.mul(0.18).add(0.025), clearance);
  // Thin the ground veil towards its ragged outer edge. A little unoccluded
  // haze between the folds keeps small areas from reading as solid islands.
  const haze = smoothstep(0.09, 0.97, radius.add(folds.mul(0.39))).oneMinus();
  const dustMask = mix(density, haze, 0.52).mul(haze.add(0.63)).mul(0.37);
  const cloudMask = mix(density, dustMask, smoothstep(0.6, 1, dust));
  const opacity = mix(cloudMask, mask, fleck).mul(alpha).mul(base).mul(open.mul(0.67).oneMinus());
  const light = shade.add(folds.mul(0.16)).add(p.y.sub(p.x).mul(0.085)).clamp();
  const soot = mix(vec3(0.009, 0.008, 0.008), vec3(0.141, 0.138, 0.131), light.pow(2));
  const earth = vec3(0.27, 0.19, 0.119).mul(light.mul(0.54).add(0.56));

  // Only the hottest pockets reach yellow-white. Radiant amber light remains on
  // the concave smoke folds after the corresponding tongues of fire have receded.
  const field = inner.sub(0.56).mul(2.01).add(folds.mul(0.66)).sub(radius.mul(0.32));
  const core = heat.add(field).mul(smoothstep(0, 0.32, heat));
  const ember = smoothstep(0.18, 1.24, core);
  const fire = vec3(ember.pow(2.14).mul(3.15), ember.pow(3.67).mul(0.66), ember.pow(7).mul(0.021)).add(
    vec3(1.18, 1.07, 0.31).mul(smoothstep(1.29, 1.97, core)),
  );
  const spark = vec3(4.2, 1.36, 0.095).mul(heat).mul(mask);
  const reflected = heat.clamp().mul(shade.oneMinus()).mul(inner);
  const nearCore = smoothstep(1.5, 8.6, shape.xz.length()).oneMinus();
  const spill = smoothstep(0.04, 0.7, time).oneMinus().mul(dust).mul(nearCore);
  const litDust = earth.add(vec3(0.41, 0.13, 0.021).mul(spill));
  material.colorNode = mix(soot, litDust, dust).add(vec3(0.19, 0.028, 0.003).mul(reflected));
  material.opacityNode = opacity;
  setEmissiveNode(material, mix(fire, spark, fleck).mul(opacity));

  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.name = 'ground-impact';
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  mesh.visible = false;
  mesh.count = 0;

  let group: ReturnType<typeof createBillows> | undefined;
  let lowDetail = false;
  const localEye = new Vector3();
  function reset() {
    mesh.visible = false;
    mesh.count = 0;
    group = undefined;
    time.value = 0;
  }
  return {
    mesh,
    tile,
    ready: atlas.ready,
    get sheet() { return atlas.sheet.value; },
    get age() {
      return time.value;
    },
    start(at: Point3, rng: Rng, pulse?: ReturnType<typeof secondaryPulse>) {
      reset();
      atlas.start();
      mesh.position.set(at.x, at.y, at.z);
      floor.value = pulse?.floor ?? 0;
      group = createBillows(rng, pulse);
    },
    update(dt: number, eye?: Point3, low = false) {
      if (!group || (mesh.visible && dt <= 0 && low === lowDetail)) return;
      lowDetail = low;
      time.value += Math.max(0, dt);
      if (eye) localEye.set(eye.x, eye.y, eye.z).sub(mesh.position);
      else localEye.set(0, 1, 0);
      upY.value = Math.hypot(localEye.x, localEye.z) / Math.max(1e-6, localEye.length());
      sampleBillows(group, time.value, localEye);
      let i = 0;
      for (const b of group) {
        if (b.alpha <= 0 || (low && b.detail)) continue;
        const dust = b.kind === 'dust';
        const stone = b.secondary?.style.masonry && b.kind === 'cloud';
        const height = dust ? dustHeight(b.size, b.y - b.floor, upY.value) : b.size;
        const frame = plumeFrame(time.value - b.delay, b.seed);
        transforms.setXYZW(i, height, b.rotation, frame, b.kind === 'fleck' ? 1 : b.strand ? -1 : 0);
        bounds.setXYZW(i, b.x, b.y, b.z, b.size * b.streak);
        tint.setXYZW(i, b.heat, clamp(b.alpha, 0, 1), b.seed, dust ? 1 : stone ? 0.58 : 0);
        i++;
      }
      if (i === 0) return reset();
      mesh.count = i;
      mesh.visible = true;
      bounds.needsUpdate = tint.needsUpdate = transforms.needsUpdate = true;
    },
    reset,
    dispose() {
      reset();
      mesh.geometry.dispose();
      material.dispose();
      atlas.dispose();
      tile.dispose();
    },
  };
}
