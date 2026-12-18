/** Raised pressure front sampled against the existing contact grid. Spec: rocket-effects.md §2.13. */
import {
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicNodeMaterial,
  RingGeometry,
  Vector3,
} from 'three/webgpu';
import { frontSpeed } from '@/sim/world/building-damage';
import type { EffectsConfig } from '@/config/effects';
import type { GroundPlane } from './surface-response';
import type { Point3 } from './emitters';

export function createShockwave(cfg: EffectsConfig['pressureFront'], ground: GroundPlane) {
  // Cross-section from trailing condensation to the leading lip, in radius order.
  const alpha = [0, 0.1, 0.24, 0.68, 0.18, 0];
  const height = [0.18, 0.45, 0.78, 1, 0.65, 0.12];
  const segments = 96;
  const geometry = new RingGeometry(0.79, 1, segments, alpha.length - 1);
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.getAttribute('position') as BufferAttribute;
  vertices.setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(vertices.count * 4), 4);
  geometry.setAttribute('color', color);
  for (let i = 0; i < vertices.count; i++) {
    color.setXYZW(i, 1.38, 1.45, 1.55, alpha[Math.floor(i / (segments + 1))]!);
  }
  const material = new MeshBasicNodeMaterial({
    side: DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    alphaTest: 1 / 255,
  });
  material.forceSinglePass = true;
  const mesh = new Mesh(geometry, material);
  mesh.name = 'ground-shockwave';
  mesh.renderOrder = 11;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const slope = new Vector3();
  let age = 0;
  let speed = 0;
  return {
    mesh,
    start(at: Point3, floor: number, reach: number) {
      mesh.position.set(at.x, at.y + floor, at.z);
      speed = frontSpeed(reach);
      age = 0;
      material.opacity = 0;
      mesh.visible = true;
    },
    update(dt: number) {
      if (!mesh.visible || dt <= 0) return;
      age += dt;
      const t = age / cfg.lifeS;
      if (t >= 1) {
        mesh.visible = false;
        return;
      }
      const radius = speed * age;
      mesh.scale.set(radius, 1, radius);
      material.opacity = Math.min(1, 14 * t) * (1 - t ** 3) ** 2;
      for (let i = 0; i < vertices.count; i++) {
        ground(vertices.getX(i) * radius, vertices.getZ(i) * radius, slope);
        const lift = height[Math.floor(i / (segments + 1))]! * Math.min(radius * 0.069, 12);
        vertices.setY(i, slope.y + 0.32 + lift);
      }
      vertices.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
