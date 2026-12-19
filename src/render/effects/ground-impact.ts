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
  cameraViewMatrix,
  float,
  instancedBufferAttribute,
  mix,
  rotate,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { clamp, type Rng } from '@/core';
import type { EffectsLevel } from '@/config/graphics';
import type { GroundPlane } from './surface-response';
import type { ImpactLight } from './impact-light';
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

export function createGroundImpact(lighting: ImpactLight, lightDirection: Vector3) {
  const tile = cloudTile();
  let age = 0;
  const thickness = uniform(0);
  const key = uniform(lighting.key);
  const fill = uniform(lighting.fill);
  const sun = cameraViewMatrix.mul(vec4(uniform(lightDirection), 0));
  const atlas = createPlumeAtlas();
  const transforms = new InstancedBufferAttribute(new Float32Array(IMPACT_COUNT * 4), 4).setUsage(
    DynamicDrawUsage,
  );
  const bounds = new InstancedBufferAttribute(new Float32Array(4 * IMPACT_COUNT), 4).setUsage(
    DynamicDrawUsage,
  );
  const tint = new InstancedBufferAttribute(new Float32Array(4 * IMPACT_COUNT), 4).setUsage(DynamicDrawUsage);
  const contact = new InstancedBufferAttribute(new Float32Array(4 * IMPACT_COUNT), 4).setUsage(
    DynamicDrawUsage,
  );
  const shape = instancedBufferAttribute(bounds, 'vec4' as const);
  const data = instancedBufferAttribute(tint, 'vec4' as const);
  const plane = instancedBufferAttribute(contact, 'vec4' as const);
  const time = plane.w;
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
  // Interpolate the tangent-plane distance and sun-facing gradient from the four
  // corners. Both stay in world space as the card turns and the camera orbits.
  const offset = rotate(p.mul(vec2(shape.w, height)).mul(0.5), transform.y);
  const normal = cameraViewMatrix.mul(vec4(plane.x.negate(), 1, plane.z.negate(), 0));
  const clearance = varying(shape.y.sub(plane.y).add(offset.dot(normal.xy)));
  const sunward = varying(rotate(p, transform.y).dot(sun.xy).add(sun.z.mul(0.26)));
  const proximity = varying(shape.xz.length());
  // Slower travelling curls bend fine upward filaments. Each delayed layer
  // gets a fresh local clock so it can roll while the foreground dissipates.
  const st = p
    .mul(0.55)
    .add(vec2(seed, seed.mul(3.7)))
    .sub(vec2(time.mul(0.08), time.mul(0.24)));
  const coarse = texture(tile, st);
  const fine = texture(tile, st.mul(vec2(3.9, 2.34)).add(coarse.rb.mul(0.51)).sub(time.mul(0.18)));
  const folds = coarse.r.sub(0.5).add(fine.b.sub(0.5).mul(0.48));
  const radius = p.length();
  const fleck = transform.w.max(0);
  const strand = transform.w.negate().max(0);
  const turbulence = coarse.rb.sub(0.5).add(fine.rb.sub(0.5).mul(0.31));
  const phase = p.x.mul(4.1).add(seed.mul(28)).sub(time.mul(3.9));
  const curl = vec2(phase.mul(0.6).cos(), phase.sin()).mul(strand.mul(0.097));
  const warp = turbulence.mul(dust.mul(0.1).add(0.29).add(strand.mul(0.14)));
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
  const wear = smoothstep(0.62, 1.63, time).max(dust).max(open);
  const fray = smoothstep(0.21, 0.86, inner.add(folds.mul(1.14)).add(fine.r.sub(0.5).mul(0.52)));
  // Pinch the advancing edge of each spray and break up the silhouette
  // with the same advected fields as the interior. No extra texture reads.
  const jet = vec2(p.x, p.y.mul(p.x.add(1).mul(strand).mul(0.57).add(1)));
  const rim = jet.length().sub(folds.mul(0.41)).add(fine.r.sub(0.5).mul(0.17));
  const density = coverage
    .mul(mix(float(1), fray, wear.max(0.24)))
    .mul(smoothstep(0.54, 0.97, rim).oneMinus())
    .mul(smoothstep(0.91, 1, radius).oneMinus());
  const base = smoothstep(0, height.mul(0.116).add(0.025), clearance);
  // Thin the ground veil towards its ragged outer edge. A little unoccluded
  // haze between the folds keeps small areas from reading as solid islands.
  const haze = smoothstep(0.09, 0.97, radius.add(folds.mul(0.39))).oneMinus();
  const dustMask = mix(density, haze, 0.55).mul(haze.add(0.73)).mul(0.47);
  // A thin, shaded veil links the low rolls to the faster outward dust sweep.
  const foot = smoothstep(0.19, 1.52, clearance)
    .oneMinus()
    .mul(smoothstep(0.07, 0.38, time));
  const skirt = foot.mul(haze).mul(0.31);
  const cloudMask = mix(density.max(skirt), dustMask, smoothstep(0.6, 1, dust));
  // Build optical depth in the cooling column, keeping gaps in the dust and edges.
  const ash = thickness.mul(smoothstep(0.21, 0.9, time)).mul(smoothstep(0, 0.4, dust).oneMinus());
  const body = mix(cloudMask, cloudMask.mul(2.6).clamp(), ash);
  const opacity = mix(body, mask, fleck).mul(alpha).mul(base).mul(open.mul(0.67).oneMinus());
  // Remove part of the atlas's fixed upper-left bias. Preserve its small-scale
  // occlusion and relight the broad folds and their fine rim from the sky.
  const relief = shade.add(p.x.sub(p.y).mul(0.15)).add(folds.mul(0.16));
  const light = relief.add(sunward.mul(0.42)).add(coverage.oneMinus().mul(0.11)).clamp();
  const ambient = fill.mul(relief.clamp().mul(0.052).add(0.008));
  const soot = ambient.add(key.mul(light.mul(light).mul(0.215)));
  const earth = vec3(0.31, 0.219, 0.141).mul(fill.mul(0.47).add(key.mul(light.mul(0.65))));

  // Hot valleys, dark folded crests and small yellow-white tips. Sharpen the
  // travelling threshold while the larger folds keep moving underneath it.
  const seam = fine.r.sub(0.5).abs().mul(0.83);
  const field = inner.sub(0.54).mul(1.83).add(folds.mul(0.97)).add(0.1).sub(seam).sub(radius.mul(0.35));
  const core = heat.add(field).mul(smoothstep(0, 0.39, heat));
  const ember = smoothstep(0.24, 1.39, core);
  const orange = ember.mul(ember);
  const gold = orange.mul(orange);
  const peak = smoothstep(1.23, 1.88, core);
  const hot = vec3(orange.mul(3.48), gold.mul(0.71), gold.mul(gold).mul(0.028)).add(
    vec3(1.81, 1.47, 0.49).mul(peak),
  );
  // A red opening, bright folds at the centre, then a short orange burn.
  const ignition = smoothstep(0.23, 0.66, time).oneMinus();
  const crimson = vec3(ember.mul(3.45), gold.mul(0.017), gold.mul(0.002)).add(
    vec3(1.95, 0.31, 0.038).mul(peak.mul(peak)),
  );
  const fire = mix(hot, crimson, ignition);
  const spark = vec3(4.1, 1.12, 0.063).mul(heat).mul(mask);
  const reflected = heat.clamp().mul(shade.oneMinus()).mul(inner);
  const nearCore = smoothstep(1.5, 8.6, proximity).oneMinus();
  const spill = smoothstep(0.04, 0.74, time).oneMinus().mul(nearCore);
  const bounce = reflected.mul(0.67).add(spill.mul(dust.add(0.19)));
  const shadow = foot.mul(nearCore).mul(0.55).oneMinus();
  const white = vec3(0.93, 0.95, 0.99).mul(light.mul(0.63).add(0.32));
  material.colorNode = mix(mix(soot, white, ash.mul(0.92)), earth, dust)
    .add(vec3(0.42, 0.088, 0.012).mul(bounce))
    .mul(shadow);
  material.opacityNode = opacity;
  setEmissiveNode(material, mix(fire.mul(shadow), spark, fleck).mul(opacity));

  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.name = 'ground-impact';
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  mesh.visible = false;
  mesh.count = 0;

  let group: ReturnType<typeof createBillows> | undefined;
  let quality: EffectsLevel = 'high';
  const localEye = new Vector3();
  const lastEye = new Vector3();
  const slope = new Vector3();
  function reset() {
    mesh.visible = false;
    mesh.count = 0;
    group = undefined;
    age = 0;
  }
  return {
    mesh,
    tile,
    ready: atlas.ready,
    get sheet() {
      return atlas.sheet.value;
    },
    get age() {
      return age;
    },
    start(
      at: Point3,
      rng: Rng,
      pulse?: ReturnType<typeof secondaryPulse>,
      scale = 1,
      floor?: number,
      incoming?: Point3,
      collapse = false,
    ) {
      reset();
      thickness.value = plumeDensity(scale);
      atlas.start();
      mesh.position.set(at.x, at.y, at.z);
      group = createBillows(rng, pulse, scale, floor, incoming, collapse);
    },
    update(dt: number, eye: Point3 | undefined, level: EffectsLevel, groundPlane: GroundPlane) {
      if (!group) return;
      if (eye) localEye.set(eye.x, eye.y, eye.z).sub(mesh.position);
      else localEye.set(0, 1, 0);
      if (mesh.visible && dt <= 0 && level === quality && lastEye.equals(localEye)) return;
      lastEye.copy(localEye);
      quality = level;
      age += Math.max(0, dt);
      const upY = Math.hypot(localEye.x, localEye.z) / Math.max(1e-6, localEye.length());
      sampleBillows(group, age, localEye, lighting.wind);
      let i = 0;
      for (const b of group) {
        if (b.alpha <= 0) continue;
        if (b.detail && (level === 'low' || (level === 'medium' && b.kind !== 'cloud'))) continue;
        const dust = b.kind === 'dust';
        const stone = b.secondary?.style.masonry && b.kind === 'cloud';
        const height = dust ? dustHeight(b.size, b.y - b.floor, upY) : b.size;
        const frame = plumeFrame(age - b.delay, b.seed);
        groundPlane(b.x, b.z, slope);
        contact.setXYZW(i, slope.x, b.floor + slope.y, slope.z, age - b.delay);
        transforms.setXYZW(i, height, b.rotation, frame, b.kind === 'fleck' ? 1 : b.strand ? -1 : 0);
        bounds.setXYZW(i, b.x, b.y + (dust ? slope.y : 0), b.z, b.size * b.streak);
        const opacity = dust ? b.alpha * lighting.dust : b.alpha;
        tint.setXYZW(i, b.heat, clamp(opacity, 0, 1), b.seed, dust ? 1 : stone ? 0.58 : 0);
        i++;
      }
      if (i === 0) return reset();
      mesh.count = i;
      mesh.visible = true;
      bounds.needsUpdate = tint.needsUpdate = transforms.needsUpdate = contact.needsUpdate = true;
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

export function plumeDensity(scale: number) {
  return clamp((scale - 1) / 11, 0, 1);
}
