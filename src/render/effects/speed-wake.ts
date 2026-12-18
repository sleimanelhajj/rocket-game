/** Peripheral airflow in camera space. See speed-effects.md. */
import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
} from 'three/webgpu';
import { createRng } from '@/core';

const count = 56;
export function speedWake(camera: PerspectiveCamera) {
  const rng = createRng(158);
  const lanes = Array.from({ length: count }, (_, i) => {
    const angle = ((i + rng.next()) * 2 * Math.PI) / count;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const edge = Math.max(Math.abs(x), Math.abs(y));
    return {
      x: x / edge,
      y: y / edge,
      phase: rng.next(),
      speed: rng.range(0.78, 1.39),
      stretch: rng.range(0.6, 1.4),
      light: rng.range(0.48, 1),
    };
  });
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(count * 6 * 3), 3).setUsage(DynamicDrawUsage);
  const colour = new Float32BufferAttribute(new Float32Array(count * 6 * 4), 4).setUsage(DynamicDrawUsage);
  const indices: number[] = [];
  for (let i = 0; i < count; i++) {
    const k = i * 6;
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4);
  }
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colour);
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.visible = false;
  mesh.name = 'supersonic-streaks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  let travel = 0;
  function update(mach: number, dt: number) {
    mesh.visible = mach > 1;
    if (!mesh.visible) return;
    const strength = MathUtils.clamp((mach - 1) / 2, 0, 1);
    const onset = MathUtils.smoothstep(mach, 1, 1.22);
    travel += Math.max(0, dt) * (1.35 + 1.45 * strength);
    const depth = Math.max(camera.near * 2, 1);
    const h = depth / camera.projectionMatrix.elements[5]!;
    const w = depth / camera.projectionMatrix.elements[0]!;
    mesh.position.copy(camera.position);
    mesh.quaternion.copy(camera.quaternion);
    material.opacity = onset * (0.16 + 0.28 * strength);
    let i = 0;
    for (const lane of lanes) {
      const t = (lane.phase + travel * lane.speed) % 1;
      const progress = t * t;
      const start = 0.56 + 0.65 * progress;
      const length = (0.03 + 0.16 * strength) * lane.stretch * (0.5 + t);
      const alpha = lane.light * Math.sin(t * Math.PI) ** 2;
      for (let j = 0; j < 3; j++) {
        const r = start + length * (j === 1 ? 0.7 : j / 2);
        const thickness = j === 1 ? (0.0018 + 0.0014 * strength) * Math.min(w, h) : 0.00005;
        for (let side = -1; side <= 1; side += 2) {
          positions.setXYZ(
            i,
            lane.x * r * w - side * lane.y * thickness,
            lane.y * r * h + side * lane.x * thickness,
            -depth,
          );
          colour.setXYZW(i, 0.65, 0.85, 1, j === 1 ? alpha : 0);
          i++;
        }
      }
    }
    positions.needsUpdate = colour.needsUpdate = true;
  }
  return {
    mesh,
    update,
    reset() {
      travel = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
