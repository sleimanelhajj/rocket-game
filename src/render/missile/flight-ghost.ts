/** Visual-only replay of the best Distance Run. Spec: flight-history.md. */
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  type Object3D,
} from 'three/webgpu';
import type { GhostTrack } from '@/core/flight-history';
import { VEHICLE_MODELS } from '@/config/missile-visuals';
import { lerp } from '@/core/math';

const TINT = 0x4dd2ff;
const TRAIL_POINTS = 12;

function createVisual(template?: Object3D) {
  const root = new Group();
  root.name = 'personal-best';
  const material = new MeshBasicMaterial({
    color: TINT,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  // Clone transforms only. The vehicle loader still owns all GLB geometry and textures.
  const body = template?.clone() ?? new Group();
  body.getObjectByName(VEHICLE_MODELS.missile.boosterNode)?.removeFromParent();
  body.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    part.castShadow = part.receiveShadow = false;
    part.material = material;
  });
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(TRAIL_POINTS * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const line = new Line(
    geometry,
    new LineBasicMaterial({
      color: TINT,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  line.frustumCulled = false;
  root.add(body, line);
  return { root, body, material, positions, line };
}

/** Find the last keyframe at or before t. The final interval may be shorter. */
function segment(track: GhostTrack, t: number) {
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((track[mid]?.[0] ?? Infinity) <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function createFlightGhost(scene: Object3D, template?: Object3D) {
  let visual: ReturnType<typeof createVisual> | undefined;
  const next = new Quaternion();
  return {
    update(track: GhostTrack | null, timeS: number) {
      if (!track || track.length < 2 || !(timeS >= 0 && timeS <= (track.at(-1)?.[0] ?? 0))) {
        if (visual) visual.root.visible = false;
        return;
      }
      if (!visual) {
        visual = createVisual(template);
        scene.add(visual.root);
      }
      const { root, body, positions, line } = visual;
      const index = segment(track, timeS);
      const a = track[index];
      const b = track[index + 1];
      if (!a || !b) return;
      root.visible = true;
      const f = (timeS - a[0]) / (b[0] - a[0]);
      const p = body.position.set(lerp(a[1], b[1], f), lerp(a[2], b[2], f), lerp(a[3], b[3], f));
      next.set(b[4], b[5], b[6], b[7]).normalize();
      body.quaternion.set(a[4], a[5], a[6], a[7]).normalize().slerp(next, f);

      positions.setXYZ(0, p.x, p.y, p.z);
      let count = 1;
      for (let i = index; i >= 0 && count < TRAIL_POINTS; i--) {
        const point = track[i];
        if (point) positions.setXYZ(count++, point[1], point[2], point[3]);
      }
      positions.needsUpdate = true;
      line.geometry.setDrawRange(0, count);
    },
    dispose() {
      if (!visual) return;
      visual.root.removeFromParent();
      visual.material.dispose();
      visual.line.material.dispose();
      visual.line.geometry.dispose();
      visual = undefined;
    },
  };
}
