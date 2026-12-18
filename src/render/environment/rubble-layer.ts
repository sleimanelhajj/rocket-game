/** One instanced draw for solid core slabs, coarse outer walls and masonry chips. */
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import { createRng } from '@/core';
import { frontSpeed } from '@/sim/world/building-damage';
import { fractureBody } from './building-breakup';

export function rubbleLayer() {
  const pieces: {
    arrival: number;
    frame: Matrix4;
    size: Vector3;
    body: ReturnType<typeof fractureBody>;
    color: Color;
  }[] = [];
  const rng = createRng(229);
  function add(
    frame: Matrix4,
    origin: Vector3,
    width: number,
    height: number,
    depth: number,
    power: number,
    detailed: boolean,
    full: boolean,
    radius: number,
  ) {
    const touch = origin
      .clone()
      .clamp(new Vector3(-width / 2, 0, -depth / 2), new Vector3(width / 2, height, depth / 2));
    const gap = origin.distanceTo(touch);
    const severity = Math.max(0, 1 - gap / radius);
    const count = Math.min(12, Math.max(2, Math.ceil(height / 4.8)));
    const step = height / count;
    const tint = new Color().setRGB(0.49, 0.43, 0.36).multiplyScalar(rng.range(0.58, 1.16));
    function block(x: number, y: number, z: number, w: number, h: number, d: number, chip = false) {
      const local = new Vector3(x, y, z),
        size = new Vector3(w, h, d);
      const distance = local.distanceTo(origin);
      if (!full && local.distanceTo(touch) > 1.7 + Math.min(width, depth) * 0.64 * severity ** 2) return;
      const intensity = Math.max(0.12, 1 - distance / (radius + 5));
      const delay =
        gap / frontSpeed(radius) + Math.min(0.29, 0.055 + (distance - gap) / 280 + rng.range(0, 0.056));
      const body = fractureBody(
        local,
        size.clone().multiplyScalar(0.5),
        origin,
        power,
        intensity,
        Math.floor(rng.next() * 1e7),
        delay,
        0.14 + y * 0.022,
        chip,
      );
      pieces.push({
        arrival: gap / frontSpeed(radius),
        frame,
        size,
        body,
        color: tint.clone().multiplyScalar(rng.range(0.48, 1.14)),
      });
    }
    if (!full) block(touch.x, touch.y, touch.z, 0.8, 0.6, 0.45, true);
    for (let level = 0; level < count; level++) {
      const y = (level + 0.5) * step;
      for (const side of [-1, 1]) {
        for (const j of [-1, 0, 1]) {
          // Real thickness remains visible along the torn edges after overturn.
          if (!detailed && full) {
            block((j * width) / 3, y, side * (depth / 2 - 0.24), width / 3, step, 0.48);
            block(side * (width / 2 - 0.24), y, (j * depth) / 3, 0.48, step, depth / 3);
          }
          if (full && (level % 2 === 0 || level === count - 1)) {
            // Leave the roof to the fractured exterior. Break interior bays at
            // offset seams so the floors don't fall as a single tiled lid.
            if (!detailed || level < count - 1) {
              const split = rng.range(0.34, 0.66);
              for (const column of [-1, 1]) {
                const span = column < 0 ? split : 1 - split;
                const cx = (j + column * (1 - span) * 0.5) * width * 0.29;
                for (const row of [-1, 1]) {
                  block(
                    cx,
                    y + 0.38 * step,
                    side * depth * (0.21 + row * 0.102),
                    width * 0.285 * span,
                    rng.range(0.26, 0.52),
                    depth * 0.2,
                  );
                }
              }
            }
          }
          if (detailed || j === 0) {
            const length = rng.range(0.45, 2.4);
            block(
              j * width * 0.31,
              rng.range(0.15, 0.85) * step + level * step,
              side * depth * 0.42,
              length,
              rng.range(0.2, 0.7),
              rng.range(0.35, 1.1),
              true,
            );
          }
        }
      }
    }
  }
  function build() {
    if (!pieces.length) return;
    const mesh = new InstancedMesh(
      new BoxGeometry(),
      new MeshStandardMaterial({ roughness: 0.95 }),
      pieces.length,
    );
    mesh.name = 'impact-masonry';
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.setColorAt(0, new Color());
    const matrix = new Matrix4(),
      tone = new Color();
    return {
      mesh,
      update(age: number) {
        for (let i = 0; i < pieces.length; i++) {
          const { size, body, frame, color, arrival } = pieces[i]!;
          if (age < arrival) {
            mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
            continue;
          }
          body.sample(age);
          mesh.setMatrixAt(i, matrix.compose(body.position, body.rotation, size).premultiply(frame));
          mesh.setColorAt(i, tone.copy(color).multiplyScalar(body.shade));
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      },
      // The instance buffers now own the final transforms and colours.
      freeze() {
        pieces.length = 0;
      },
      dispose() {
        mesh.removeFromParent();
        mesh.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
      },
    };
  }
  return { add, build };
}
