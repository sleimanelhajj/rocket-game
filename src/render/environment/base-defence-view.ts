/** Scripted arcade flyby. See docs/specs/base-defence-view.md. */
import {
  DataTexture,
  Group,
  LinearFilter,
  MathUtils,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Object3D,
  type Scene,
} from 'three/webgpu';
import type { CourseTarget } from '@/config/target-course';
import type { DefencePhase } from '@/sim/base-defence';

function puffMap() {
  const n = 48;
  const bytes = new Uint8Array(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) * 2) / n - 1;
    const y = ((Math.floor(i / n) + 0.5) * 2) / n - 1;
    bytes[4 * i + 3] = 255 * Math.max(0, 1 - x * x - y * y) ** 3;
  }
  const map = new DataTexture(bytes, n, n);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createBaseDefenceView(scene: Scene, fleet?: Object3D) {
  const shot = new Group();
  shot.name = 'Base interceptor';
  shot.visible = false;
  scene.add(shot);
  const body = fleet?.getObjectByName('Grad')?.clone();
  if (body) {
    body.visible = true;
    body.scale.setScalar(5);
    shot.add(body);
  }
  const map = puffMap();
  const plume = Array.from({ length: 14 }, (_, i) => {
    const sprite = new Sprite(
      new SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        color: i === 0 ? 0xff4616 : i < 3 ? 0xfff8ce : i < 6 ? 0xff9134 : 0xffebd4,
        opacity: i < 3 ? 1 : (14 - i) / 14,
      }),
    );
    shot.add(sprite);
    return sprite;
  });
  const start = new Vector3();
  const forward = new Vector3();
  const side = new Vector3();
  const next = new Vector3();
  const inverse = new Quaternion();

  // The same animation can be evaluated at any replay timestamp.
  function pose(out: Vector3, player: Vector3, approach: number, pass: number) {
    const time = 1 - (1 - approach) * (1 - pass) ** 1.5;
    const remaining = (1 - time) ** 4.4;
    const gap = 160 * time * (1 - time);
    const depth = Math.hypot(player.x - start.x, player.z - start.z) * remaining + gap;
    const sweep = Math.sin(time * Math.PI * 3);
    out.lerpVectors(player, start, remaining);
    out.addScaledVector(side, depth * sweep * 0.34 + 22 * MathUtils.smoothstep(pass, 0, 0.56));
    out.y += depth * 0.18 * Math.sin(time * Math.PI) + pass * 8;
    out.addScaledVector(forward, 190 * pass ** 4 - gap);
  }

  return {
    update(
      target: CourseTarget | undefined,
      position: Vector3,
      phase: DefencePhase,
      progress: number,
      evadedProgress = 0,
    ) {
      const pass = phase === 'evaded' ? MathUtils.clamp(evadedProgress, 0, 1) : 0;
      shot.visible = !!target && (phase === 'incoming' || (phase === 'evaded' && pass < 1));
      if (!target || !shot.visible) return;
      start.set(target.x, target.y + target.size[1], target.z);
      forward.subVectors(position, start).setY(0);
      if (forward.lengthSq() < 1) forward.set(0, 0, 1);
      forward.normalize();
      side.set(forward.z, 0, -forward.x);
      const approach = MathUtils.clamp(progress, 0, 1);
      pose(shot.position, position, approach, pass);
      if (pass > 0) pose(next, position, approach, Math.min(1, pass + 0.01));
      else pose(next, position, Math.min(1, approach + 0.01), 0);
      if (next.distanceToSquared(shot.position) < 1e-8) next.copy(shot.position).add(forward);
      shot.lookAt(next);

      // Preserve a legible flare at the far end of the course. The fleet faces +Z.
      const distance = shot.position.distanceTo(position);
      const scale = 1 + distance * 0.011;
      shot.scale.setScalar(scale);
      inverse.copy(shot.quaternion).invert();
      const beat = approach * 115 + pass * 41;
      const flare = 1 + 0.09 * Math.sin(beat);
      for (let i = 0; i < plume.length; i++) {
        const puff = plume[i]!;
        // Trace the last 0.16 seconds, crossing the dodge boundary when necessary.
        const age = pass - i * 0.021;
        pose(puff.position, position, Math.max(0, approach + Math.min(0, age) / 3), Math.max(0, age));
        puff.position.sub(shot.position).applyQuaternion(inverse).divideScalar(scale);
        puff.position.z -= 6.825;
        const width = i === 0 ? 14 : i < 3 ? 5 : 5 + i * 0.64;
        puff.scale.setScalar(width * flare * (1 + i * 0.045));
      }
    },
    dispose() {
      shot.removeFromParent();
      for (const puff of plume) puff.material.dispose();
      map.dispose();
    },
  };
}
