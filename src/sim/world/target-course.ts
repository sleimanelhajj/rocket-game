/** Shared positions, grading and arcade contacts. See docs/specs/target-course.md. */
import { civilianPlots } from '@/config/civilian-sites';
import { AIRCRAFT_SIZE, AIRFIELD_FOOTPRINT, HANGAR_ID, MAINTENANCE_ID, parkedJets } from '@/config/airfield';
import { impactPower, impactRadius, type Career } from '@/config/career';
import { CIVIC_CENTRES, CITY_FOOTPRINT, CITY_PLAZA, withinDistrict, hasCity } from '@/config/city-sites';
import { SCOUT_ID, SCOUT_RUN, TARGETS, type CourseTarget } from '@/config/target-course';
import type { IslandWorld } from './island-world';
import { lerp } from '@/core/math';
import { RUBBLE_HEIGHT } from './building-damage';
import { smoothstep } from './heightfield';
import { attachTruckRoutes, buildRoute, nearRoad, truckPose } from './course-roads';

interface Point {
  x: number;
  y: number;
  z: number;
}

type Pose = Point & { yaw: number; pitch: number };
const moving = (t: CourseTarget) => t.id === 42 || t.model === 'Truck' || t.id === SCOUT_ID;

/** The HUD tracks the lead tank. Rendering and collisions share the same offsets. */
export function coursePieces(sites: readonly CourseTarget[]): CourseTarget[] {
  return sites.flatMap((t) =>
    t.id === 42
      ? Array.from({ length: 5 }, (_, i) => (i ? { ...t, z: t.z - i * 32, route: undefined } : t))
      : [t],
  );
}

export function targetPose(t: CourseTarget & Partial<Pose>, seconds: number): Pose {
  const { x, y, z, yaw, pitch } = t;
  if (yaw !== undefined && pitch !== undefined) return { x, y, z, yaw, pitch };
  const time = Math.max(0, seconds);
  if (t.model === 'Truck') return truckPose(t, time);
  if (t.id === 42) return { x, y, z: z + Math.min(590, time * 11), yaw: 0, pitch: 0 };
  const advance = t.id === SCOUT_ID ? Math.min(SCOUT_RUN.distance, SCOUT_RUN.speed * time) : 0;
  return { x, y, z: z + advance, yaw: 0, pitch: 0 };
}

/** A resolved contact carries its own rotation and no longer follows a route. */
function atPose(site: CourseTarget, pose: Pose): CourseTarget {
  return moving(site) ? { ...site, route: undefined, ...pose } : site;
}

export function footprint(t: CourseTarget) {
  if (t.id === 43) return [145, 120] as const;
  if (t.id === 42) return [14, 620] as const;
  if (t.city) return CITY_FOOTPRINT;
  if (t.id === HANGAR_ID) return AIRFIELD_FOOTPRINT;
  if (t.model === 'Barracks' || t.model === 'Headquarters') return [55, 45] as const;
  return [t.size[0] / 2 + 6, t.size[2] / 2 + 6] as const;
}

/** Only touch the new Distance Run grid. A graded inner patch meets the original slopes
 * over the next two grid cells. Leave the launch apron and all shoreline cells alone. */
function grade(world: IslandWorld, t: Point, [w, d]: readonly [number, number]) {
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

function gradeFortress(world: IslandWorld, site: Point) {
  const { heights, verticesPerSide: n, cellSizeM: cell, halfExtentM: half } = world.heightfield;
  for (let z = Math.ceil((half + site.z - 1020) / cell); z <= (half + site.z + 1020) / cell; z++)
    for (let x = Math.ceil((half + site.x - 1020) / cell); x <= (half + site.x + 1020) / cell; x++) {
      const r = Math.hypot(x * cell - half - site.x, z * cell - half - site.z);
      if (r >= 1020) continue;
      const i = z * n + x;
      heights[i] = lerp(site.y, heights[i]!, smoothstep(900 + cell * Math.SQRT2, 1020, r));
    }
}
export function prepareTargets(world: IslandWorld): readonly CourseTarget[] {
  if (world.halfExtent < 20000) return [];
  if (world.source === 'authored') {
    for (const plot of civilianPlots) {
      // The village overlooks the first ridge. Keep the clock tower visible from the pad.
      const y = world.groundHeightAt(plot.x, plot.z);
      grade(world, { ...plot, y: plot === civilianPlots[0] ? Math.max(y, 300) : y }, [215, 215]);
    }
  }
  const list: CourseTarget[] = [];
  for (const spec of TARGETS) {
    if ((spec.model === 'Safehouse' || spec.model === 'Command') && world.source !== 'authored') continue;
    const x = world.launchPad.x + spec.east,
      z = world.launchPad.z - spec.north;
    if (Math.max(Math.abs(x), Math.abs(z)) + world.heightfield.cellSizeM >= world.halfExtent) continue;
    const y = world.groundHeightAt(x, z);
    if (y <= world.seaLevel) continue;
    const site = {
      ...spec,
      city: world.source === 'authored' && hasCity(spec.id),
      x,
      y: spec.id === 1 || spec.id === SCOUT_ID ? world.launchPad.heightM : y,
      z,
      range: Math.hypot(spec.east, spec.north),
    };
    // Both sheds share the first hangar's graded runway. City vehicles use the existing plaza.
    const inPlaza = list.some(
      (t) => t.city && Math.abs(x - t.x) <= CITY_PLAZA.width / 2 && Math.abs(z - t.z) <= CITY_PLAZA.depth / 2,
    );
    if (
      !site.road &&
      site.id !== MAINTENANCE_ID &&
      site.model !== 'Command' &&
      site.model !== 'Safehouse' &&
      !site.model.startsWith('Jet') &&
      !inPlaza
    ) {
      if (site.model === 'Headquarters') gradeFortress(world, site);
      else if (site.id !== 42) grade(world, site, footprint(site));
    }
    list.push(site);
  }
  if (world.source === 'authored')
    for (const centre of CIVIC_CENTRES) {
      const { x, z } = centre;
      grade(
        world,
        { x, z, y: 'height' in centre ? centre.height : world.groundHeightAt(x, z) },
        CITY_FOOTPRINT,
      );
    }
  // Match the adjacent radar pad at the shared edge of the terrain grid.
  // A level meadow for the creative grid. The valley road is graded separately.
  if (world.source === 'authored') {
    const z = world.launchPad.z - 812;
    grade(world, { x: 0, y: list.find((t) => t.id === 2)?.y ?? world.groundHeightAt(0, z), z }, [200, 156]);
  }
  const convoy = list.find((t) => t.id === 42);
  const compound = list.find((t) => t.id === 43);
  if (convoy && compound) {
    const path = Array.from({ length: 101 }, (_, i) => ({
      x: convoy.x,
      z: compound.z + 10 * i,
      halfWidth: 7,
    }));
    grade(world, { x: compound.x, y: compound.y, z: compound.z + 500 }, [18, 500]);
    list[list.indexOf(convoy)] = { ...convoy, y: compound.y, route: buildRoute(path, world.groundHeightAt) };
  }
  // Roads and city grading can move foundations after the objectives are placed.
  return attachTruckRoutes(list, world.groundHeightAt, world).map((t) =>
    t.model === 'Command' || t.model === 'Safehouse' ? { ...t, y: world.groundHeightAt(t.x, t.z) } : t,
  );
}

/** Reject only final vegetation placements, leaving the deterministic generators untouched. */
export function onCourseSite(sites: readonly CourseTarget[], x: number, z: number) {
  let hasDistricts = false;
  for (const t of sites) {
    if (t.city) {
      hasDistricts = true;
      continue;
    }
    if (t.route && nearRoad(t.route, x, z)) return true;
    const dx = Math.abs(t.x - x),
      dz = Math.abs(t.z - z);
    if (t.model === 'Headquarters' && dx * dx + dz * dz <= 1000 ** 2) return true;
    if (dx > 750 || dz > CITY_FOOTPRINT[1]) continue;
    const [w, d] = footprint(t);
    if (dx <= w && dz <= d) return true;
  }
  return hasDistricts && CIVIC_CENTRES.some((c) => withinDistrict(c, x, z));
}

/** Evaluate only on ground contact. Return the pose used for scoring so effects agree. */
export function courseSplash(
  sites: readonly CourseTarget[],
  point: Point,
  seconds: number,
  levels: Career['levels'],
  nuclear = false,
): CourseTarget | undefined {
  const radius = impactRadius(levels.radius);
  const reach = Math.max(10 * impactPower(levels.warhead), radius);
  let closest = Infinity;
  let result: CourseTarget | undefined;
  for (const site of sites) {
    // A commander is inside the building, above the foundation.
    const pose = targetPose(site, seconds);
    const centreY = pose.y + (site.model === 'Safehouse' || site.model === 'Command' ? site.size[1] / 2 : 0);
    const distance = Math.hypot(point.x - pose.x, point.y - centreY, point.z - pose.z);
    const limit = nuclear ? reach * 3 : site.id === SCOUT_ID ? reach : radius;
    if (limit > 0 && distance <= limit && distance < closest) {
      closest = distance;
      result = atPose(site, pose);
    }
  }
  return result;
}

// Box entry as a fraction of this game tick. A miss returns Infinity.
export function boxEntry(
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

// Inverse of the renderer's YXZ rotation, sampled independently at each end of a tick.
function localPoint(point: Point, pose: Point & Partial<Pose>) {
  const x = point.x - pose.x,
    y = point.y - pose.y,
    z = point.z - pose.z;
  if (!pose.yaw && !pose.pitch) return { x, y, z };
  const yaw = pose.yaw ?? 0,
    pitch = pose.pitch ?? 0;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const forward = z * c + x * s;
  return {
    x: x * c - z * s,
    y: y * Math.cos(pitch) + forward * Math.sin(pitch),
    z: forward * Math.cos(pitch) - y * Math.sin(pitch),
  };
}

function hangarEntry({ id, wreckedJets }: CourseTarget, from: Point, to: Point) {
  let at = Infinity;
  function box(x: number, y: number, z: number, w: number, h: number, d: number) {
    at = Math.min(at, boxEntry(from.x - x, from.y - y, from.z - z, to.x - x, to.y - y, to.z - z, w, h, d));
  }
  function pair(x: number, y: number, z: number, w: number, h: number, d: number) {
    box(-x, y, z, w, h, d);
    box(x, y, z, w, h, d);
  }
  if (id === MAINTENANCE_ID) {
    // Side walls, sliding leaves, rear service portal and front truss.
    pair(38, 0, 0, 2, 20, 48);
    pair(30, 0, 23, 18, 17, 2);
    pair(26, 0, -23.4, 25.6, 20, 1.2);
    box(0, 17, -23.4, 27, 3, 1.2);
    box(0, 17.25, 23, 78, 3.25, 1.5);
    // The two roof strips leave a central opening above the aircraft.
    pair(29.5, 19.9, 0, 19, 0.7, 48);
    pair(29.5, 20.6, 0, 6.8, 2.2, 40);
    box(0, 19.9, -18.6, 40, 0.7, 10.8);
    box(0, 16, -11.7, 41.6, 2, 3.2);
    box(-12, 5, -11.7, 1.5, 13, 1.2);
  } else {
    // Central spine, walls, stacked doors and partly retracted roof.
    box(0, 0, 0, 9, 26, 48);
    pair(36, 0, 0, 6, 20, 48);
    pair(34.5, 0, 22, 9, 15, 2);
    box(0, 0, -20, 78, 24, 8);
    box(0, 21, -17, 60, 4, 14);
    box(0, 14, 22.5, 78, 1.5, 1);
  }
  const [w, h, d] = AIRCRAFT_SIZE;
  for (const jet of parkedJets(id)) {
    const wreck = wreckedJets?.includes(jet.model);
    box(jet.x, wreck ? 0 : jet.y, jet.z, w, wreck ? RUBBLE_HEIGHT : h, d);
  }
  return at;
}

export function courseHit(sites: readonly CourseTarget[], a: Point, b: Point, start: number, end: number) {
  let best: CourseTarget | undefined;
  let at = Infinity;
  for (const t of sites) {
    const [w, h, d] = t.size;
    const dynamic = moving(t);
    const p = dynamic ? targetPose(t, start) : t;
    const q = dynamic ? targetPose(t, end) : t;
    const margin = dynamic ? d / 2 : 0;
    if (Math.min(a.y - p.y, b.y - q.y) > h + margin || Math.max(a.y - p.y, b.y - q.y) < -margin) continue;
    if (
      Math.abs(a.x - p.x) > w + d + Math.abs(b.x - a.x) + Math.abs(q.x - p.x) ||
      Math.abs(a.z - p.z) > w + d + Math.abs(b.z - a.z) + Math.abs(q.z - p.z)
    )
      continue;
    const from = localPoint(a, p),
      to = localPoint(b, q);
    const entry =
      t.model === 'Hangar' && h > RUBBLE_HEIGHT
        ? hangarEntry(t, from, to)
        : boxEntry(from.x, from.y, from.z, to.x, to.y, to.z, w, h, d);
    if (entry < at) {
      at = entry;
      best = dynamic ? atPose(t, targetPose(t, lerp(start, end, entry))) : t;
    }
  }
  return best ? { target: best, at } : undefined;
}
