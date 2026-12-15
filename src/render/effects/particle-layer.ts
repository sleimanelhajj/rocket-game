/** Sorted world-space billows, with one dynamic instanced draw per blend mode. */
import {
  AdditiveBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  SpriteNodeMaterial,
  Vector3,
  type DataTexture,
} from 'three/webgpu';
import {
  cameraPosition,
  cameraViewMatrix,
  instancedBufferAttribute,
  mix,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { setEmissiveNode } from './emissive';
import { cloudTile } from './cloud-tile';
import type { Point3 } from './emitters';
import { isAlive, particleVisual, type ParticlePool, type ParticleVisual } from './particle-pool';

export type ParticleBlend = 'smoke' | 'fire';

export interface ParticleLayer {
  readonly mesh: Mesh;
  sync(pool: ParticlePool, eye?: Point3): void;
  dispose(): void;
}

export interface ParticleLook {
  readonly tile: DataTexture;
  readonly lightDirection: Vector3;
  readonly low: boolean;
  readonly groundAge: number;
}

export function createParticleLayer(
  capacity: number,
  blend: ParticleBlend,
  intensity = 1,
  look?: ParticleLook,
): ParticleLayer {
  const tile = look?.tile ?? cloudTile();
  const geometry = new PlaneGeometry(1, 1);
  function buffer(name: string) {
    const a = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  }
  const bounds = buffer('puffBounds'),
    flow = buffer('puffFlow'),
    rgba = buffer('puffTint'),
    shape = buffer('puffShape');
  const mat = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 1 / 255,
    blending: blend === 'fire' ? AdditiveBlending : NormalBlending,
  });
  const c = instancedBufferAttribute(rgba, 'vec4' as const);
  const b = instancedBufferAttribute(bounds, 'vec4' as const);
  const axis = instancedBufferAttribute(flow, 'vec4' as const);
  const params = instancedBufferAttribute(shape, 'vec4' as const);
  const projected = cameraViewMatrix.mul(vec4(axis.xyz, 0)).xy;
  const angle = projected.y.atan(projected.x.add(0.00001));
  mat.positionNode = b.xyz;
  mat.rotationNode = angle;
  mat.scaleNode = vec2(b.w.add(projected.length()), params.z);

  // Phase travels with a puff, never with its index after re-sorting or pool compaction.
  const p = uv().sub(0.5).mul(2);
  const phase = params.x;
  const age = axis.w;
  const st = p
    .mul(0.46)
    .add(vec2(phase, phase.mul(3.7)))
    .sub(vec2(age.mul(0.1), age.mul(0.16)));
  const coarse = texture(tile, st);
  const detail =
    look?.low || blend === 'fire'
      ? coarse.b
      : texture(tile, st.mul(2.35).add(coarse.rb.mul(0.31)).add(age.mul(0.17))).r;
  const folds = coarse.r.sub(0.5).add(detail.sub(0.5).mul(0.48));
  const r = p.length();
  const density = smoothstep(0.18, 0.96, r.sub(folds.mul(0.84)))
    .oneMinus()
    .mul(smoothstep(0.76, 1, r).oneMinus());
  // Bottom feather for low dust curtains plus a distance fade for the chase camera.
  const base = smoothstep(0, 0.19, params.y.add(p.y.mul(0.5)));
  const filament = smoothstep(0, 0.4, p.y.abs())
    .oneMinus()
    .mul(smoothstep(0.36, 1, p.x.abs()).oneMinus());
  const dist = b.xyz.sub(cameraPosition).length();
  const fade = smoothstep(1.8, b.w.mul(0.8).add(6.2), dist);
  const opacity = c.a
    .mul(density.max(filament.mul(params.w)))
    .mul(fade)
    .mul(base);
  if (blend === 'fire') {
    mat.colorNode = vec3(0);
    setEmissiveNode(mat, c.rgb.mul(intensity).mul(opacity));
  } else {
    // Approximate a round cross-section with cool fill and a sun-facing cap.
    const sun = uniform(look?.lightDirection ?? new Vector3(0, 1, 0));
    const light = cameraViewMatrix.mul(vec4(sun, 0));
    const screen = vec2(
      p.x.mul(angle.cos()).sub(p.y.mul(angle.sin())),
      p.x.mul(angle.sin()).add(p.y.mul(angle.cos())),
    );
    const shade = screen.dot(light.xy).mul(0.43).add(coarse.g.mul(0.39)).add(folds).add(0.35).clamp();
    const tint = mix(vec3(0.47, 0.55, 0.65), vec3(1.26, 1.17, 1.07), shade);
    mat.colorNode = c.rgb.mul(tint).mul(intensity);
  }
  mat.opacityNode = opacity;

  const mesh = new Mesh(geometry, mat);
  mesh.name = 'particles_' + blend;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  mesh.renderOrder = blend === 'fire' ? 11 : 10;
  const v: ParticleVisual = { size: 0, r: 0, g: 0, b: 0, alpha: 0 };
  const order: number[] = [];
  const depths = new Float64Array(capacity);
  const farFirst = (a: number, b: number) => depths[b]! - depths[a]!;
  function sort(pool: ParticlePool, eye?: Point3) {
    order.length = 0;
    for (let i = 0; i < pool.capacity && order.length < pool.alive; i++) {
      if (!isAlive(pool, i)) continue;
      order.push(i);
      if (!eye || blend === 'fire') continue;
      const x = eye.x - pool.px[i]!,
        y = eye.y - pool.py[i]!,
        z = eye.z - pool.pz[i]!;
      depths[i] = x * x + y * y + z * z;
    }
    if (eye && blend === 'smoke') order.sort(farFirst);
  }

  return {
    mesh,
    sync(pool, eye) {
      mesh.count = pool.alive;
      mesh.visible = pool.alive > 0;
      if (!pool.alive) return;
      sort(pool, eye);
      for (let n = 0; n < order.length; n++) {
        const i = order[n]!;
        particleVisual(pool, i, v);
        const age = pool.age[i]!;
        const stretch = Math.exp(-age * 1.35);
        const clearance = Math.max(0, pool.py[i]! - pool.floor[i]!);
        const height = Math.min(v.size, clearance * 2.25);
        // Random lifetime is fixed at birth and survives quality changes.
        const phase = (pool.life[i]! * 17.79) % 1;
        bounds.setXYZW(n, pool.px[i]!, pool.py[i]!, pool.pz[i]!, v.size);
        flow.setXYZW(n, pool.ax[i]! * stretch, pool.ay[i]! * stretch, pool.az[i]! * stretch, age);
        const streak = Math.abs(pool.ax[i]!) + Math.abs(pool.ay[i]!) + Math.abs(pool.az[i]!) > 0;
        // Keep residual white trail smoke from covering the new ground plume.
        const dissolve = streak && look?.groundAge ? Math.exp(-look.groundAge * (2.8 + 3.7 * phase)) : 1;
        rgba.setXYZW(n, v.r, v.g, v.b, v.alpha * dissolve);
        shape.setXYZW(
          n,
          phase,
          Math.min(2, clearance / Math.max(0.01, height)),
          height,
          streak ? stretch : 0,
        );
      }
      bounds.needsUpdate = flow.needsUpdate = rgba.needsUpdate = shape.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      mat.dispose();
      if (!look) tile.dispose();
    },
  };
}
