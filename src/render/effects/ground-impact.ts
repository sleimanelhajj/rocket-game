/** One instanced, depth-tested layer for Distance Run ground hits. Spec: rocket-effects.md §2.13. */
import {
  DataTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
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
import { clamp, createRng, lerp, type Rng } from '@/core';
import { EFFECTS_CONFIG } from '@/config/effects';
import { setEmissiveNode } from './emissive';
import {
  createBillows,
  dustHeight,
  IMPACT_COUNT,
  sampleBillows,
  type secondaryPulse,
} from './impact-billows';
import type { Point3 } from './emitters';

/** Bake periodic turbulence and its light-facing gradient once. No per-pixel noise loops. */
function cloudTile() {
  const n = EFFECTS_CONFIG.groundImpact.noiseSize;
  const rng = createRng(773);
  const field = new Float32Array(n * n);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let cells = 4, gain = 0.52; cells <= n; cells *= 2, gain *= 0.6) {
    const grid = Float32Array.from({ length: cells * cells }, () => rng.next() - 0.5);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    for (let i = 0; i < field.length; i++) {
      const x = ((i % n) * cells) / n;
      const y = (Math.floor(i / n) * cells) / n;
      const u = Math.floor(x),
        v = Math.floor(y);
      const f = smooth(x - u);
      const a = lerp(at(u, v), at(u + 1, v), f);
      const b = lerp(at(u, v + 1), at(u + 1, v + 1), f);
      field[i] = field[i]! + gain * lerp(a, b, smooth(y - v));
    }
  }
  const bytes = new Uint8ClampedArray(n * n * 4);
  const sample = (x: number, y: number) => field[((y + n) % n) * n + ((x + n) % n)]!;
  for (let i = 0; i < field.length; i++) {
    const x = i % n,
      y = Math.floor(i / n);
    bytes[4 * i] = 255 * (0.5 + field[i]!);
    bytes[4 * i + 1] = 128 + 880 * (sample(x + 1, y - 1) - sample(x - 1, y + 1));
    bytes[4 * i + 2] = 255 * (0.5 + sample(x + 43, y + 51));
    bytes[4 * i + 3] = 255;
  }
  const tile = new DataTexture(new Uint8Array(bytes.buffer), n, n);
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.generateMipmaps = true;
  tile.magFilter = LinearFilter;
  tile.minFilter = LinearMipmapLinearFilter;
  tile.needsUpdate = true;
  return tile;
}

export function createGroundImpact() {
  const tile = cloudTile();
  const time = uniform(0);
  const upY = uniform(1);
  const floor = uniform(0);
  const transforms = new InstancedBufferAttribute(new Float32Array(IMPACT_COUNT * 2), 2).setUsage(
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
  const transform = instancedBufferAttribute(transforms, 'vec2' as const);
  const height = transform.x;
  material.scaleNode = vec2(shape.w, height);
  material.rotationNode = transform.y;

  // The coarse layer rolls upwards. Fine detail follows a different swirl inside each lobe.
  const p = uv().sub(0.5).mul(2);
  const st = p
    .mul(0.52)
    .add(vec2(seed, seed.mul(3.7)))
    .sub(vec2(0, time.mul(0.19)));
  const coarse = texture(tile, st);
  const fine = texture(tile, st.mul(2.7).add(coarse.rb.mul(0.35)).add(time.mul(0.21)));
  const folds = coarse.r.sub(0.5).add(fine.b.sub(0.5).mul(0.45));
  const radius = p.length();
  const edge = radius.sub(folds.mul(0.72));
  const clearance = shape.y.sub(floor).add(p.y.mul(0.5).mul(height).mul(upY));
  const base = smoothstep(0, height.mul(0.18).add(0.025), clearance);
  const opacity = float(1)
    .sub(smoothstep(0.43, 0.94, edge))
    .mul(float(1).sub(smoothstep(0.85, 1, radius)))
    .mul(alpha)
    .mul(base);
  const light = coarse.g.mul(0.45).add(fine.g.mul(0.24)).add(p.y.sub(p.x).mul(0.28)).add(folds);
  const soot = mix(vec3(0.018, 0.016, 0.018), vec3(0.29, 0.275, 0.26), light.clamp().pow(2));
  const earth = vec3(0.44, 0.32, 0.21).mul(light.add(0.65));
  const core = heat.mul(folds.mul(1.4).add(1.28).sub(radius.mul(0.78)));
  const ember = core.clamp();
  const flame = vec3(ember.pow(2).mul(3.4), ember.pow(4).mul(1.24), ember.pow(9).mul(0.24)).add(
    vec3(1.4, 2.6, 2.4).mul(smoothstep(1.12, 1.82, core)),
  );
  // Warm scattered light on the cooler smoke folds, fading as the core rises.
  const reflected = heat.clamp().mul(float(1).sub(ember)).mul(light.clamp());
  material.colorNode = mix(soot, earth, dust).add(vec3(0.95, 0.29, 0.045).mul(reflected));
  material.opacityNode = opacity;
  setEmissiveNode(material, flame.mul(opacity));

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
    start(at: Point3, rng: Rng, pulse?: ReturnType<typeof secondaryPulse>) {
      reset();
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
        transforms.setXY(i, dust ? dustHeight(b.size, b.y - b.floor, upY.value) : b.size, b.rotation);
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
      tile.dispose();
    },
  };
}
