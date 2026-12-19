/** Optional arcade pickups, independent of steering and mission success. See sky-rings.md. */
import type { WorldQuery } from './world/types';

export const RING_REWARD = 10;
type Point = { x: number; y: number; z: number };
export type SkyRing = Point & { radius: number; along: number };
export interface SkyRoute {
  origin: Pick<Point, 'x' | 'z'>;
  dx: number;
  dz: number;
  rings: readonly SkyRing[];
}

export function createSkyRoute(start: Point, goal: Point, world: WorldQuery, vehicle = 0): SkyRoute {
  const origin = { x: start.x, z: start.z };
  const length = Math.hypot(goal.x - start.x, goal.z - start.z);
  if (length < 1) return { origin, dx: 0, dz: 0, rings: [] };
  const dx = (goal.x - start.x) / length;
  const dz = (goal.z - start.z) / length;
  const rings: SkyRing[] = [];
  const count = Math.min(12, 2 + Math.floor(length / 900) + Number(length >= 450));
  const first = 0.8 / (count + 1);
  const last = count === 2 ? 0.64 : 1 - 1.25 / (count + 1);
  // Keep the starter path low. The final island stretch leaves room for a flatter arc.
  const rise = length * (length < 450 ? 0.095 : vehicle === 4 ? 0.105 : 0.175);
  for (let i = 0; i < count; i++) {
    const t = first + ((last - first) * i) / (count - 1);
    const along = length * t;
    const radius = Math.min(300, along * 0.21, Math.max(8, length * 0.062));
    const x = start.x + along * dx;
    const z = start.z + along * dz;
    let y = start.y + (goal.y - start.y) * t + 4 * rise * t * (1 - t);
    // Sample the lower rim, including its luminous fringe, where it crosses slopes.
    const rim = radius * 1.16;
    const intervals = Math.ceil(rim / 2);
    for (let j = -intervals; j <= intervals; j++) {
      const side = (rim * j) / intervals;
      const floor = Math.max(world.seaLevel, world.groundHeightAt(x + side * dz, z - side * dx));
      y = Math.max(y, floor + 1 + Math.sqrt(Math.max(0, rim * rim - side * side)));
    }
    rings.push({ x, y, z, radius, along });
  }
  return { origin, dx, dz, rings };
}

/** Only a forward segment through the disc pays. Up to twelve bits live for one launch. */
export function createRingCrossings({ origin, dx, dz, rings }: SkyRoute) {
  let collected = 0;
  const progress = (p: Point) => (p.x - origin.x) * dx + (p.z - origin.z) * dz;
  return (a: Point, b: Point) => {
    const from = progress(a),
      to = progress(b);
    if (to <= from) return 0;
    let hits = 0;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]!;
      if (ring.along > to) break;
      if (ring.along <= from || collected & (1 << i)) continue;
      const t = (ring.along - from) / (to - from);
      const x = a.x + (b.x - a.x) * t - ring.x;
      const y = a.y + (b.y - a.y) * t - ring.y;
      const z = a.z + (b.z - a.z) * t - ring.z;
      if (x * x + y * y + z * z <= ring.radius * ring.radius) {
        collected |= 1 << i;
        hits++;
      }
    }
    return hits;
  };
}
