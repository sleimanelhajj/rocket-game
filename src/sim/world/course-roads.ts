/** Open scenery routes in the Distance Run world. Spec: docs/specs/target-course.md. */
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '@/core/math';
import type { CourseTarget, RoadRoute, RoadRow } from '@/config/target-course';
import { smoothstep } from './heightfield';
import type { IslandWorld } from './island-world';

type Point = { x: number; z: number; halfWidth: number };
type HeightAt = IslandWorld['groundHeightAt'];
const STEP = 8;
const LEAD_IN = 8;
const TILE = 64;
const CLEARANCE = 13;
const tileKey = (ix: number, iz: number) => ix * 65536 + iz;

// Offsets in the island's XZ plane from the Blender yard. Both branches finish
// parallel, narrowing to the two halves of the driveway at the apron edge.
const APPROACHES = {
  valley: [
    [-785, 960],
    [-525, 820],
    [-225, 740],
    [-60, 540],
    [-8, 360],
    [-8, 216],
  ],
  ridge: [
    [3100, -6200],
    [2750, -5750],
    [2655, -5020],
    [2230, -4375],
    [2250, -3775],
    [1810, -3210],
    [1625, -2480],
    [1280, -1970],
    [1025, -1240],
    [880, -600],
    [785, -245],
    [750, 160],
    [555, 445],
    [290, 625],
    [95, 570],
    [18, 440],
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
  return { rows, length, terrain, ...indexRoad(rows) };
}

export function attachTruckRoutes(
  sites: readonly CourseTarget[],
  heightAt: HeightAt,
  world?: IslandWorld,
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
function gradeRoads(world: IslandWorld, paths: Map<CourseTarget, Point[]>, base: CourseTarget) {
  const { cellSizeM: cell, halfExtentM: half, verticesPerSide: n, heights } = world.heightfield;
  const profile = new Map<number, { gap: number; height: number }>();
  const reach = cell * 2.75;
  const radius = Math.ceil(reach / cell);
  for (const [truck, path] of paths) {
    const ridge = truck.road === 'ridge' ? ridgeProfile(path, world.groundHeightAt) : undefined;
    const climb = ridge ? 2400 : 1450;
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

/** Shared route samples for the marker, collision model and vehicle. */
export function truckPose(t: CourseTarget, seconds: number) {
  if (!t.route) return supplyPose(t, seconds);
  const { rows, length, terrain } = t.route;
  const distance = Math.min(length, rows[1]!.distance + seconds * 14);
  let lo = 1,
    hi = rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid]!.distance <= distance) lo = mid;
    else hi = mid;
  }
  const a = rows[lo]!,
    b = rows[hi]!;
  const f = (distance - a.distance) / (b.distance - a.distance);
  const x = lerp(a.x, b.x, f),
    z = lerp(a.z, b.z, f);
  const angle = b.yaw - a.yaw;
  return {
    x,
    z,
    y: terrain?.groundHeightAt(x, z) ?? lerp(a.y, b.y, f),
    yaw: a.yaw + f * Math.atan2(Math.sin(angle), Math.cos(angle)),
    pitch: lerp(a.pitch, b.pitch, f),
  };
}

// Relative to the plaza centre. Mirror the same rounded circuit for Kilbrae.
// Street centres are at 108 m intervals east/west and 96 m north/south.
const radius = 12;
const bend = (radius * Math.PI) / 2;
const approach = 17 + bend + 68;
const lap = 2 * (84 + 168) + 4 * bend;
function supplyPose(t: CourseTarget, seconds: number) {
  const side = t.id === 31 ? -1 : 1;
  const pose = (x: number, z: number, yaw: number) => ({
    x: t.x + side * (x - 40),
    z: t.z + (z + 29),
    y: t.y,
    yaw: side * yaw,
    pitch: 0,
  });
  const arc = (x: number, z: number, from: number, travel: number) => {
    const yaw = from + travel / radius;
    return pose(x - radius * Math.cos(yaw), z + radius * Math.sin(yaw), yaw);
  };
  let s = seconds * 8;
  if (s < 17) return pose(40, -29 + s, 0);
  if (s < 17 + bend) return arc(52, -12, 0, s - 17);
  if (s < approach) return pose(52 + s - 17 - bend, 0, Math.PI / 2);
  s = (s - approach) % lap;
  // Each half-lap is a straight, a corner, the longer straight and another corner.
  const back = s >= lap / 2;
  if (back) s -= lap / 2;
  const heading = back ? -Math.PI / 2 : Math.PI / 2;
  if (s < 84) return pose(back ? 204 - s : 120 + s, back ? -192 : 0, heading);
  s -= 84;
  if (s < bend) return arc(back ? 120 : 204, back ? -180 : -12, heading, s);
  s -= bend;
  if (s < 168) return pose(back ? 108 : 216, back ? -180 + s : -12 - s, back ? 0 : Math.PI);
  return arc(back ? 120 : 204, back ? -12 : -180, back ? 0 : Math.PI, s - 168);
}
