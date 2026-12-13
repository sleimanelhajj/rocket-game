/** Shared positions, grading and arcade contacts. See docs/specs/target-course.md. */
import { TARGETS, type CourseTarget, type TargetSpec } from '@/config/target-course';
import type { SandboxWorld } from './sandbox-world';
import { lerp } from '@/core/math';
import { smoothstep } from './heightfield';
import { attachTruckRoutes, nearRoad, truckPose } from './course-roads';

interface Point {
  x: number;
  y: number;
  z: number;
}

export function targetPose(t: CourseTarget, seconds: number) {
  if (t.route) return truckPose(t.route, seconds);
  return { x: t.x, y: t.y, z: t.z, yaw: 0, pitch: 0 };
}

function footprint(t: TargetSpec) {
  if (t.model === 'Hangar') return [300, 155] as const;
  if (t.model === 'Barracks') return [55, 45] as const;
  return [t.size[0] / 2 + 6, t.size[2] / 2 + 6] as const;
}

/** Only touch the new Distance Run grid. A graded inner patch meets the original slopes
 * over the next two grid cells. Leave the launch apron and all shoreline cells alone. */
function grade(world: SandboxWorld, t: CourseTarget) {
  const [w, d] = footprint(t);
  const { heights, verticesPerSide: n, cellSizeM: cell, halfExtentM: half } = world.heightfield;
  const x0 = Math.floor((half + t.x - w) / cell),
    x1 = Math.ceil((half + t.x + w) / cell);
  const z0 = Math.floor((half + t.z - d) / cell),
    z1 = Math.ceil((half + t.z + d) / cell);
  const pad = world.launchPad;
  for (let z = Math.max(1, z0 - 1); z <= Math.min(n - 2, z1 + 1); z++) {
    for (let x = Math.max(1, x0 - 1); x <= Math.min(n - 2, x1 + 1); x++) {
      const i = z * n + x;
      if (Math.hypot(x * cell - half - pad.x, z * cell - half - pad.z) <= pad.flatRadiusM + cell * Math.SQRT2)
        continue;
      if (
        [0, 1, -1, n, -n, n - 1, n + 1, -n - 1, -n + 1].some(
          (offset) => heights[i + offset]! <= world.seaLevel,
        )
      )
        continue;
      const edge = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));
      heights[i] = lerp(t.y, heights[i]!, smoothstep(0, 2, edge));
    }
  }
}

export function prepareTargets(world: SandboxWorld): readonly CourseTarget[] {
  if (world.halfExtent < 60000) return [];
  const list: CourseTarget[] = [];
  for (const spec of TARGETS) {
    const x = world.launchPad.x + spec.east,
      z = world.launchPad.z - spec.north;
    if (Math.max(Math.abs(x), Math.abs(z)) + world.heightfield.cellSizeM >= world.halfExtent) continue;
    const y = world.groundHeightAt(x, z);
    if (y <= world.seaLevel) continue;
    const site = {
      ...spec,
      x,
      y: spec.model === 'Tank' ? world.launchPad.heightM : y,
      z,
      range: Math.hypot(spec.east, spec.north),
    };
    // Both aircraft use the existing hangar floor.
    if (!site.road && !site.model.startsWith('Jet')) grade(world, site);
    list.push(site);
  }
  return attachTruckRoutes(list, world.groundHeightAt, world);
}

/** Reject only final vegetation placements, leaving the deterministic generators untouched. */
export function onCourseSite(sites: readonly CourseTarget[], x: number, z: number) {
  for (const t of sites) {
    if (t.route && nearRoad(t.route, x, z)) return true;
    const dx = Math.abs(t.x - x),
      dz = Math.abs(t.z - z);
    if (dx > 550 || dz > 230) continue;
    const [w, d] = footprint(t);
    if (dx <= w && dz <= d) return true;
  }
  return false;
}

// Box entry as a fraction of this game tick. A miss returns Infinity.
function box(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  w: number,
  h: number,
  d: number,
) {
  let lo = 0,
    hi = 1;
  const axis = (a: number, b: number, min: number, max: number) => {
    if (a === b) return a >= min && a <= max;
    const u = (min - a) / (b - a),
      v = (max - a) / (b - a);
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
    return lo <= hi;
  };
  return axis(ax, bx, -w / 2, w / 2) && axis(ay, by, 0, h) && axis(az, bz, -d / 2, d / 2) ? lo : Infinity;
}

export function courseHit(sites: readonly CourseTarget[], a: Point, b: Point, start: number, end: number) {
  let best: CourseTarget | undefined;
  let at = Infinity;
  for (const t of sites) {
    const [w, h, d] = t.size;
    const p = t.route ? truckPose(t.route, start) : t;
    const q = t.route ? targetPose(t, end) : p;
    if (Math.min(a.y - p.y, b.y - q.y) > h || Math.max(a.y - p.y, b.y - q.y) < 0) continue;
    if (
      Math.abs(a.x - p.x) > w + d + Math.abs(b.x - a.x) + Math.abs(q.x - p.x) ||
      Math.abs(a.z - p.z) > w + d + Math.abs(b.z - a.z) + Math.abs(q.z - p.z)
    )
      continue;
    const yaw = 'yaw' in p ? p.yaw : 0;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const ax = (a.x - p.x) * c - (a.z - p.z) * s,
      az = (a.z - p.z) * c + (a.x - p.x) * s;
    const bx = (b.x - q.x) * c - (b.z - q.z) * s,
      bz = (b.z - q.z) * c + (b.x - q.x) * s;
    const test = (x: number, z: number, width: number, depth: number) =>
      box(ax - x, a.y - p.y, az - z, bx - x, b.y - q.y, bz - z, width, h, depth);
    // The central spine, side walls and rear of the open structure are separate from its two bays.
    const entry =
      t.model === 'Hangar'
        ? Math.min(test(0, 0, 9, d), test(-36, 0, 6, d), test(36, 0, 6, d), test(0, -20, w, 8))
        : test(0, 0, w, d);
    if (entry < at) {
      at = entry;
      best = t;
    }
  }
  return best ? { target: best, at } : undefined;
}
