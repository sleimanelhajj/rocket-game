/** Open scenery routes in the Distance Run world. Spec: docs/specs/target-course.md. */
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '@/core/math';
import type { CourseTarget, RoadRoute, RoadRow } from '@/config/target-course';
import { smoothstep } from './heightfield';
import type { SandboxWorld } from './sandbox-world';

type Point = { x: number; z: number; halfWidth: number };
type HeightAt = SandboxWorld['groundHeightAt'];
const STEP = 8;
const LEAD_IN = 8;
const STOP_SHORT = 12;
const SPEED = 22;
const BRAKE_SECONDS = 4;
const TILE = 64;
const CLEARANCE = 13;
const tileKey = (ix: number, iz: number) => ix * 65536 + iz;

// Offsets in the island's XZ plane from the Blender yard. Both branches finish
// parallel, narrowing to the two halves of the driveway at the apron edge.
const APPROACHES = {
  valley: [
    [-1660, 2090],
    [-1180, 1850],
    [-980, 1350],
    [-680, 980],
    [-310, 777],
    [-90, 644],
    [-18, 480],
    [-8, 360],
    [-8, 216],
  ],
  ridge: [
    [6200, -12400],
    [5500, -11500],
    [5310, -10040],
    [4460, -8750],
    [4500, -7550],
    [3620, -6420],
    [3250, -4960],
    [2560, -3940],
    [2050, -2480],
    [1760, -1200],
    [1570, -490],
    [1470, 320],
    [1190, 750],
    [780, 970],
    [370, 846],
    [105, 650],
    [18, 480],
    [8, 360],
    [8, 216],
  ],
} as const;

function alignment(t: CourseTarget, base: CourseTarget): Point[] {
  const branch = t.road!;
  const knots = [new Vector3(t.x, 0, t.z)];
  for (const [x, z] of APPROACHES[branch]) knots.push(new Vector3(base.x + x, 0, base.z + z));
  const path = new CatmullRomCurve3(knots);
  path.arcLengthDivisions = knots.length * 40;
  const points: Point[] = path
    .getSpacedPoints(Math.ceil(path.getLength() / STEP))
    .map(({ x, z }) => ({ x, z, halfWidth: 8 }));
  const start = path.getTangent(0);
  points.unshift({ x: t.x - start.x * LEAD_IN, z: t.z - start.z * LEAD_IN, halfWidth: 8 });
  const side = branch === 'valley' ? -1 : 1;
  for (let i = 1; i <= 24; i++) {
    const ahead = (i * 180) / 24;
    const halfWidth = lerp(8, 3, smoothstep(0, 132, ahead));
    points.push({ x: base.x + side * halfWidth, z: base.z + 216 - ahead, halfWidth });
  }
  return points;
}

/** Index only tiles intersected by the road margin. A scatter query on an empty
 * hillside never walks all of the points on the long road. */
function indexRoad(rows: readonly RoadRow[]) {
  const nearby = new Map<number, number[]>();
  const bounds = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
  for (const [i, p] of rows.entries()) {
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.minZ = Math.min(bounds.minZ, p.z);
    bounds.maxZ = Math.max(bounds.maxZ, p.z);
    if (!i) continue;
    const a = rows[i - 1]!;
    const loX = Math.floor((Math.min(a.x, p.x) - CLEARANCE) / TILE);
    const hiX = Math.floor((Math.max(a.x, p.x) + CLEARANCE) / TILE);
    const loZ = Math.floor((Math.min(a.z, p.z) - CLEARANCE) / TILE);
    const hiZ = Math.floor((Math.max(a.z, p.z) + CLEARANCE) / TILE);
    for (let x = loX; x <= hiX; x++)
      for (let z = loZ; z <= hiZ; z++) {
        const key = tileKey(x, z);
        const indices = nearby.get(key);
        if (indices) indices.push(i);
        else nearby.set(key, [i]);
      }
  }
  return { nearby, bounds };
}

export function nearRoad(route: RoadRoute, x: number, z: number, radius = CLEARANCE) {
  const { rows, bounds: b } = route;
  if (x < b.minX - radius || x > b.maxX + radius || z < b.minZ - radius || z > b.maxZ + radius) return false;
  if (radius > CLEARANCE) {
    // Conservative visibility: bound each 16-row group by its first point and arc length.
    for (let i = 0; i < rows.length; i += 16) {
      const p = rows[i]!;
      const limit = radius + rows[Math.min(i + 16, rows.length - 1)]!.distance - p.distance;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 <= limit * limit) return true;
    }
    return false;
  }
  const indices = route.nearby.get(tileKey(Math.floor(x / TILE), Math.floor(z / TILE)));
  if (!indices) return false;
  for (const i of indices) {
    const p = rows[i - 1]!,
      q = rows[i]!;
    const dx = q.x - p.x,
      dz = q.z - p.z;
    const s = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz), 0, 1);
    if ((x - p.x - s * dx) ** 2 + (z - p.z - s * dz) ** 2 <= radius * radius) return true;
  }
  return false;
}

function buildRoute(points: Point[], heightAt: HeightAt, terrain?: RoadRoute['terrain']): RoadRoute {
  let length = 0;
  const rows = points.map(({ x, z, halfWidth }, i): RoadRow => {
    const a = points[Math.max(0, i - 1)]!,
      b = points[Math.min(points.length - 1, i + 1)]!;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const pitch = -Math.atan2(heightAt(b.x, b.z) - heightAt(a.x, a.z), Math.hypot(b.x - a.x, b.z - a.z));
    const dx = Math.cos(yaw) * halfWidth,
      dz = -Math.sin(yaw) * halfWidth;
    if (i) length += Math.hypot(x - a.x, z - a.z);
    return {
      x,
      y: heightAt(x, z),
      z,
      yaw,
      pitch,
      halfWidth,
      distance: length,
      leftY: heightAt(x - dx, z - dz),
      rightY: heightAt(x + dx, z + dz),
    };
  });
  const durationS = (length - STOP_SHORT - LEAD_IN) / SPEED + BRAKE_SECONDS / 2;
  return { rows, length, durationS, terrain, ...indexRoad(rows) };
}

export function truckPose(route: RoadRoute, seconds: number) {
  const { rows, durationS, length } = route;
  const time = clamp(seconds, 0, durationS);
  const left = durationS - time;
  const distance =
    left < BRAKE_SECONDS
      ? length - STOP_SHORT - (SPEED * left * left) / (2 * BRAKE_SECONDS)
      : rows[1]!.distance + SPEED * time;
  let lo = 1,
    hi = rows.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid]!.distance <= distance) lo = mid;
    else hi = mid;
  }
  const a = rows[lo]!,
    b = rows[hi]!;
  const f = clamp((distance - a.distance) / (b.distance - a.distance), 0, 1);
  const x = lerp(a.x, b.x, f),
    z = lerp(a.z, b.z, f);
  const turn = b.yaw - a.yaw;
  return {
    x,
    z,
    y: route.terrain?.groundHeightAt(x, z) ?? lerp(a.y, b.y, f),
    yaw: a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * f,
    pitch: lerp(a.pitch, b.pitch, f),
  };
}

export function attachTruckRoutes(
  sites: readonly CourseTarget[],
  heightAt: HeightAt,
  world?: SandboxWorld,
): readonly CourseTarget[] {
  const base = sites.find((t) => t.model === 'Barracks');
  if (!base) return sites;
  const paths = new Map<CourseTarget, Point[]>();
  for (const t of sites) if (t.road) paths.set(t, alignment(t, base));
  if (world) gradeRoads(world, paths, base);
  const terrain = world ? { cellSizeM: world.heightfield.cellSizeM, groundHeightAt: heightAt } : undefined;
  return sites.map((t) => {
    const path = paths.get(t);
    return path ? { ...t, y: heightAt(t.x, t.z), route: buildRoute(path, heightAt, terrain) } : t;
  });
}

/** Preserve the long ridge's rolling profile. Sample the original grid before
 * grading, smoothing over several cells to keep small bumps off the road. */
function ridgeProfile(path: Point[], heightAt: HeightAt) {
  const spacing = 24;
  const samples: number[] = [];
  for (let i = 1; i < path.length; i += spacing) {
    let total = 0;
    for (let offset = -4; offset <= 4; offset++) {
      const p = path[clamp(i + offset * spacing, 1, path.length - 1)]!;
      total += heightAt(p.x, p.z);
    }
    samples.push(total / 9);
  }
  return (index: number) => {
    const t = clamp((index - 1) / spacing, 0, samples.length - 1);
    const i = Math.floor(t);
    return lerp(samples[i]!, samples[Math.ceil(t)]!, t - i);
  };
}

/** Smooth the shoulders of the two roads on the derived terrain. Pick the closest
 * approach per vertex before applying any changes so the join is order independent. */
function gradeRoads(world: SandboxWorld, paths: Map<CourseTarget, Point[]>, base: CourseTarget) {
  const { cellSizeM: cell, halfExtentM: half, verticesPerSide: n, heights } = world.heightfield;
  const profile = new Map<number, { gap: number; height: number }>();
  const reach = cell * 2.75;
  const radius = Math.ceil(reach / cell);
  for (const [truck, path] of paths) {
    const ridge = truck.road === 'ridge' ? ridgeProfile(path, world.groundHeightAt) : undefined;
    const climb = ridge ? 4650 : 3100;
    let remaining = 0;
    for (let i = path.length - 1; i >= 0; i--) {
      const p = path[i]!;
      const next = path[i + 1];
      if (next) remaining += Math.hypot(next.x - p.x, next.z - p.z);
      if (i % 8 !== 1 && next) continue;
      const cx = Math.round((half + p.x) / cell),
        cz = Math.round((half + p.z) / cell);
      const tangent = path[Math.max(i - 1, 0)]!;
      const vx = p.x - tangent.x,
        vz = p.z - tangent.z;
      const speed = Math.hypot(vx, vz);
      for (let zi = Math.max(1, cz - radius); zi <= Math.min(n - 2, cz + radius); zi++) {
        for (let xi = Math.max(1, cx - radius); xi <= Math.min(n - 2, cx + radius); xi++) {
          const k = zi * n + xi;
          const dx = xi * cell - half - p.x,
            dz = zi * cell - half - p.z;
          const gap = Math.hypot(dx, dz);
          if (gap >= reach || gap >= (profile.get(k)?.gap ?? Infinity)) continue;
          const along = (dx * vx + dz * vz) / speed;
          const index = i + along / STEP;
          const ground = ridge ? lerp(truck.y, ridge(index), smoothstep(300, 1200, index * STEP)) : truck.y;
          const height = lerp(base.y, ground, smoothstep(350, climb, remaining - along));
          profile.set(k, { gap, height });
        }
      }
    }
  }
  for (const [k, { gap, height }] of profile) {
    if (
      [0, 1, -1, n, -n, n - 1, n + 1, 1 - n, -1 - n].some((offset) => heights[k + offset]! <= world.seaLevel)
    )
      continue;
    heights[k] = lerp(height, heights[k]!, smoothstep(cell * Math.SQRT2 + 12, reach, gap));
  }
}
