/**
 * Draws a ParticlePool as one instanced, camera-facing sprite mesh. Soft round puffs with noisy edges come
 * from the shader (no texture). Spec: docs/specs/rocket-effects.md §2.7
 */
import {
  AdditiveBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  SpriteNodeMaterial,
} from 'three/webgpu';
import { cameraPosition, float, instanceIndex, instancedBufferAttribute, mx_noise_float, smoothstep, uv, vec3 } from 'three/tsl';
import { setEmissiveNode } from './emissive';
import { isAlive, particleVisual, type ParticlePool, type ParticleVisual } from './particle-pool';

export type ParticleBlend = 'smoke' | 'fire';

export interface ParticleLayer {
  readonly mesh: Mesh;
  /** Copies live particles into the GPU buffers. */
  sync(pool: ParticlePool): void;
  dispose(): void;
}

const NOISE_SCALE = 3.2;
const NOISE_EDGE = 0.35;
/** Puffs closer to the camera than this fade out (no giant blobs filling the screen). */
const NEAR_FADE_M: readonly [number, number] = [2, 10];

export function createParticleLayer(capacity: number, blend: ParticleBlend, intensity = 1): ParticleLayer {
  const offset = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
  const size = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
  const rgba = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);

  const mat = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: blend === 'fire' ? AdditiveBlending : NormalBlending,
  });
  const c = instancedBufferAttribute(rgba, 'vec4' as const);
  const centre = instancedBufferAttribute(offset, 'vec3' as const);
  mat.positionNode = centre;
  mat.scaleNode = instancedBufferAttribute(size);
  // Soft disc whose edge is broken up by per-particle 3D noise → puffy, irregular smoke.
  const centred = uv().sub(0.5).mul(2);
  const n = mx_noise_float(vec3(centred.mul(NOISE_SCALE), float(instanceIndex).mul(7.31)));
  const d = centred.length().add(n.mul(NOISE_EDGE));
  const disc = smoothstep(float(1), float(0.15), d);
  const nearFade = smoothstep(float(NEAR_FADE_M[0]), float(NEAR_FADE_M[1]), centre.sub(cameraPosition).length());
  const opacity = c.a.mul(disc).mul(nearFade);
  if (blend === 'fire') {
    // Emissive (premultiplied) so the bloom pass picks it up; no diffuse colour.
    mat.colorNode = vec3(0);
    setEmissiveNode(mat, c.rgb.mul(intensity).mul(opacity));
  } else {
    mat.colorNode = c.rgb.mul(intensity);
  }
  mat.opacityNode = opacity;

  const mesh = new Mesh(new PlaneGeometry(1, 1), mat);
  mesh.name = `particles_${blend}`;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = blend === 'fire' ? 11 : 10;

  const v: ParticleVisual = { size: 0, r: 0, g: 0, b: 0, alpha: 0 };
  return {
    mesh,
    sync(pool) {
      const o = offset.array as Float32Array;
      const s = size.array as Float32Array;
      const col = rgba.array as Float32Array;
      let n = 0;
      for (let i = 0; i < pool.capacity && n < capacity; i++) {
        if (!isAlive(pool, i)) continue;
        particleVisual(pool, i, v);
        o[n * 3] = pool.px[i]!;
        o[n * 3 + 1] = pool.py[i]!;
        o[n * 3 + 2] = pool.pz[i]!;
        s[n] = v.size;
        col[n * 4] = v.r;
        col[n * 4 + 1] = v.g;
        col[n * 4 + 2] = v.b;
        col[n * 4 + 3] = v.alpha;
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      offset.needsUpdate = true;
      size.needsUpdate = true;
      rgba.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
    },
  };
}
