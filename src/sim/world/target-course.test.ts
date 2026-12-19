import { readFileSync } from 'node:fs';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from './index';
import { courseHit, courseSplash, onCourseSite, targetPose } from './target-course';
import { ArcRun } from '@/sim/arc-run';
import { damageAfter, damagedTarget, NO_DAMAGE, readDamage, RUBBLE_HEIGHT } from './building-damage';
import { DEFAULT_CAREER } from '@/config/career';
import { parkedJets } from '@/config/airfield';
import { NEUTRAL_CONTROLS } from '@/core';
import { Quaternion, Vector3 } from 'three';

const read = (file: string) => readFileSync('public/assets/terrain/' + file);
const bytes = (file: string) => new Uint8Array(read(file)).buffer;
const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
const grid = parseHeightmapAsset(meta, bytes('island-01.u16'));
const base = createWorldFromHeightmap(
  meta,
  grid,
  parseTerrainMasks(meta.masks!, grid.verticesPerSide, bytes(meta.masks!.file)),
);
const original = grid.heights.slice();
const wide = createDistanceWorld(base);
const sites = wide.targets!;

it('places 23 distinct rewards on dry land up to the final base at 12 km, preserving Play', () => {
  expect(sites.map((t) => t.id)).toEqual([
    41, 1, 2, 3, 4, 11, 18, 12, 13, 37, 5, 17, 20, 38, 7, 44, 24, 39, 40, 28, 42, 43, 30,
  ]);
  expect(sites[0]).toMatchObject({ id: 41, model: 'Scout', reward: 20, north: 120, east: 0 });
  expect(sites.at(-1)).toMatchObject({ id: 30, name: 'Marshal Voss’s base', range: 12000 });
  expect(sites.map((t) => t.reward)).toEqual([
    20, 15, 20, 25, 30, 45, 50, 55, 60, 70, 75, 80, 90, 100, 110, 112, 115, 130, 165, 180, 200, 225, 250,
  ]);
  expect(sites.every((t, i) => !i || t.range > sites[i - 1]!.range)).toBe(true);
  expect(sites.at(-2)!.range).toBeLessThan(11000);
  const fort = sites.at(-1)!;
  for (let i = 0; i < 64; i++) {
    const x = fort.x + 900 * Math.cos(i),
      z = fort.z + 900 * Math.sin(i);
    expect(wide.groundHeightAt(x, z)).toBeCloseTo(fort.y, 3);
    expect(onCourseSite(sites, x, z)).toBe(true);
  }
  expect(sites.every((t) => t.reward > 0)).toBe(true);
  for (const site of sites) {
    expect(site.y).toBeGreaterThan(wide.seaLevel);
    expect(wide.groundHeightAt(site.x, site.z), site.name).toBeCloseTo(site.y, 1);
    expect(onCourseSite(sites, site.x, site.z)).toBe(true);
  }
  expect(grid.heights.every((v, i) => v === original[i])).toBe(true);
  expect(onCourseSite(sites, 0, 0)).toBe(false);
});
it('requires direct hits at baseline and uses live positions for upgraded ground contacts', () => {
  const truck = sites.find((t) => t.route)!;
  const pose = targetPose(truck, 7);
  const p = { ...pose, x: pose.x + 12 };
  expect(courseSplash(sites, p, 7, DEFAULT_CAREER.levels)).toBeUndefined();
  const levels = { ...DEFAULT_CAREER.levels, radius: 8 };
  expect(courseSplash(sites, p, 7, levels)?.id).toBe(truck.id);
  expect(courseSplash(sites, p, 7, levels)?.x).toBe(pose.x);
  expect(courseSplash(sites, p, 0, levels)).toBeUndefined();
  expect(courseSplash(sites, { ...p, y: p.y + 2 }, 7, levels)).toBeUndefined();
});
it('supports the entire first prop after grading the neighbouring site', () => {
  const t = sites.find((t) => t.id === 1)!;
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) {
      expect(wide.groundHeightAt(t.x + (dx * t.size[0]) / 2, t.z + (dz * t.size[2]) / 2)).toBeCloseTo(t.y, 2);
    }
});
it('keeps the runway level and the building and apron at their authored position', () => {
  const apron = sites.find((t) => t.model === 'Hangar')!;
  expect(sites[15]).toMatchObject({
    id: 44,
    name: 'Maintenance hangar',
    model: 'Hangar',
    briefing: 'Maintenance',
    east: 410,
    north: 8000,
    size: [78, 24, 48],
    z: apron.z,
  });
  expect(sites[15]!.y).toBeCloseTo(apron.y, 3);
  for (const x of [-560, -550, -410, -285, 0, 285, 410, 550, 560])
    for (const z of [-50, -40, 0, 112, 140, 150]) {
      expect(wide.groundHeightAt(apron.x + x, apron.z + z)).toBeCloseTo(apron.y, 2);
      expect(onCourseSite(sites, apron.x + x, apron.z + z)).toBe(true);
    }
  const base = sites.find((t) => t.model === 'Barracks')!;
  expect(base).toMatchObject({ east: 480, north: 1780, x: 480, z: 8620 });
  expect(base.y).toBeGreaterThan(wide.seaLevel);
  for (const x of [-47, 47])
    for (const z of [-36, 36]) expect(wide.groundHeightAt(base.x + x, base.z + z)).toBeCloseTo(base.y, 2);
});

it('keeps the Dunrock link level over the extended runway pavement', () => {
  const t = sites.find((t) => t.id === 7)!;
  for (let x = -550; x <= -285; x += 5)
    for (let z = 95; z <= 130; z += 5) expect(wide.groundHeightAt(t.x + x, t.z + z)).toBeCloseTo(t.y, 3);
});

it('moves the column, a truck and the Scout while keeping static landmarks fixed', () => {
  const base = sites.find((t) => t.model === 'Barracks')!;
  expect(sites.filter((t) => t.route)).toHaveLength(2);
  expect(sites.filter((t) => t.model === 'Truck')).toHaveLength(1);
  for (const t of sites) {
    const pose = targetPose(t, 0);
    expect(pose).toMatchObject({ x: t.x, y: t.y, z: t.z });
    if (t.model !== 'Truck' && t.model !== 'Scout' && t.id !== 42) {
      expect(targetPose(t, 60)).toEqual(pose);
      continue;
    }
    const moving = targetPose(t, 7);
    expect(moving).not.toEqual(pose);
    const start = { ...moving, y: moving.y + 8 };
    const hit = courseHit([t], start, moving, 7, 7);
    expect(hit?.target.id).toBe(t.id);
    expect(targetPose(hit!.target, 23)).toEqual(moving);
    expect(courseHit([t], start, moving, 0, 0)).toBeUndefined();
    const splash = courseSplash([t], moving, 7, { ...DEFAULT_CAREER.levels, radius: 8 });
    expect(targetPose(splash!, 23)).toEqual(moving);
    if (t.id === 42) {
      expect(t.route?.rows[0]?.z).toBe(sites.at(-2)?.z);
      for (const row of t.route!.rows) expect(row.y).toBeCloseTo(t.y, 2);
      continue;
    }
    if (!t.route) continue;
    const side = t.road === 'valley' ? -1 : 1;
    expect(t.route.rows.at(-1)).toMatchObject({ x: base.x + 3 * side, z: base.z + 36, halfWidth: 3 });
    expect(pose.yaw).toBeCloseTo(t.route.rows[1]!.yaw);
    expect(pose.pitch).toBeCloseTo(t.route.rows[1]!.pitch);
    expect(targetPose(t, 3000)).toMatchObject({ x: base.x + 3 * side, z: base.z + 36 });
  }
});
it('sweeps the approaching Scout over a stationary point and stops short of the launcher', () => {
  const scout = { ...sites[0]!, model: 'Scout', size: [1, 2, 1] as const };
  const point = { x: scout.x, y: scout.y + 0.5, z: scout.z + 7 };
  const hit = courseHit([scout], point, point, 0, 4)!;
  expect(hit.target.z).toBeCloseTo(point.z - scout.size[2] / 2);
  expect(hit.target.z).toBeCloseTo(scout.z + hit.at * 14);
  expect(targetPose(scout, 30)).toEqual({ x: scout.x, y: scout.y, z: scout.z + 65, yaw: 0, pitch: 0 });
});
it('keeps the paved approaches continuous, passable and clear without emptying the old road footprint', () => {
  for (const site of sites.filter((t) => t.road)) {
    const rows = site.route!.rows;
    expect(rows.length).toBeLessThan(3000);
    for (const [i, row] of rows.entries()) {
      if (!i) continue;
      const prev = rows[i - 1]!;
      const gap = Math.hypot(row.x - prev.x, row.z - prev.z);
      expect(gap).toBeLessThan(9);
      expect(gap).toBeGreaterThan(1);
      expect(Math.abs(row.y - prev.y) / gap).toBeLessThan(0.35);
      expect(Math.abs(row.leftY - row.rightY) / (row.halfWidth * 2)).toBeLessThan(0.22);
      expect(
        onCourseSite(
          sites,
          row.x + Math.cos(row.yaw) * row.halfWidth,
          row.z - Math.sin(row.yaw) * row.halfWidth,
        ),
      ).toBe(true);
    }
    expect(onCourseSite(sites, site.x - 120, site.z)).toBe(false);
  }
});
it('grounds the road at its authored start', () => {
  for (const t of sites.filter((t) => t.route))
    expect(targetPose(t, 0).y).toBeCloseTo(wide.groundHeightAt(t.x, t.z), 3);
});
it('uses the road elevation at the parked prop for the impact effect', () => {
  const truck = sites.find((t) => t.road)!;
  const t = { ...truck, y: truck.y - 40 };
  const run = new ArcRun({ ...wide, targets: [t] }, wide.launchPad, DEFAULT_CAREER.levels, 0, {
    position: new Vector3(t.x, truck.y + 2, t.z),
    orientation: new Quaternion(),
  });
  run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
  const p = targetPose(t, 1 / 60);
  run.position.set(p.x, p.y + 2, p.z);
  expect(run.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
  expect(run.hit?.id).toBe(t.id);
  expect(run.hit?.y).toBeCloseTo(wide.groundHeightAt(run.position.x, run.position.z), 4);
});
it('shares the two parked aircraft and single maintenance aircraft with the scene', () => {
  expect(parkedJets(7)).toEqual([
    { model: 'JetA', x: -18, y: 0.1, z: 5 },
    { model: 'JetB', x: 18, y: 0.1, z: 5 },
  ]);
  expect(parkedJets(44)).toEqual([{ model: 'JetB', x: 0, y: 0.1, z: 5 }]);
  expect(parkedJets(30)).toEqual([]);
});

it.each([
  [7, -18],
  [7, 18],
  [44, 0],
])('credits aircraft to hangar %i in bay %i and preserves clearance', (id, x) => {
  const t = sites.find((t) => t.id === id)!;
  const point = (y: number, z: number, dx = x) => ({ x: t.x + dx, y: t.y + y, z: t.z + z });
  const sweep = (y: number, z: number, dx = x) => courseHit(sites, point(y, 40, dx), point(y, z, dx), 0, 1);
  expect(sweep(2, 5)?.target).toBe(t);
  expect(sweep(2, -30)?.at).toBeCloseTo((40 - 16) / 70, 5);
  expect(sweep(10, 0)).toBeUndefined();
  if (id === 7) expect(sweep(10, -30)?.target).toBe(t);
  else {
    expect(sweep(10, -30)).toBeUndefined();
    expect(sweep(10, -30, 16)?.target).toBe(t);
    expect(sweep(18, 20)?.target).toBe(t);
    for (const [dx, z] of [
      [29, 5],
      [-29, -5],
      [0, -18],
      [0, -12],
    ] as const)
      expect(courseHit(sites, point(32, z, dx), point(10, z, dx), 0, 1)?.target).toBe(t);
  }
  expect(sweep(5, 0, 38)?.target).toBe(t);
  expect(courseHit(sites, point(2, 140), point(2, 40), 0, 1)).toBeUndefined();
  const roof = courseHit(sites, point(32, 5), point(10, 5), 0, 1);
  expect(roof).toBeUndefined();
});

it('leaves the other bay usable and retains each aircraft wreck across separate partial hits', () => {
  const main = sites.find((t) => t.id === 7)!;
  const blast = (x: number) => ({ x: main.x + x, y: main.y + 1, z: main.z + 29 });
  const first = damageAfter(wide, NO_DAMAGE, blast(-18), 16, 1);
  const left = damagedTarget(main, readDamage([...first]));
  const cross = (t: typeof main, x: number, h: number) => {
    const start = { ...blast(x), y: main.y + h };
    return courseHit([t], start, { ...start, z: main.z }, 0, 1);
  };
  expect(first.get('target:7')?.full).toBe(false);
  expect(cross(left, -18, 3)).toBeUndefined();
  expect(cross(left, -18, 1)).toBeDefined();
  expect(cross(left, 18, 3)).toBeDefined();
  const both = readDamage([...damageAfter(wide, first, blast(18), 16, 1)]);
  expect(both.get('target:7')?.full).toBe(false);
  expect(both.get('jet:7:JetA')).toEqual({ ...blast(-18), radius: 16, power: 1, full: true });
  expect(cross(damagedTarget(main, both), -18, 3)).toBeUndefined();
  expect(cross(damagedTarget(main, both), 18, 3)).toBeUndefined();
  expect(readDamage([['jet:44:JetA', both.get('jet:7:JetA')]]).size).toBe(0);
});

it.each([7, 44])('clears the original roof and aircraft after a full collapse at site %i', (id) => {
  const t = sites.find((t) => t.id === id)!;
  const rubble = damagedTarget(t, new Map([['target:' + id, { ...t, power: 1, radius: 20, full: true }]]));
  const above = { x: t.x + 33, y: t.y + 36, z: t.z };
  expect(courseHit([rubble], above, { ...above, y: t.y + 3 }, 0, 1)).toBeUndefined();
  expect(courseHit([rubble], above, { ...above, y: t.y }, 0, 1)?.at).toBeCloseTo(1 - RUBBLE_HEIGHT / 36);
});

it('keeps the bays open, distinguishes the hangar from empty ground', () => {
  for (const t of sites.filter((t) => t.model === 'Hangar')) {
    const start = { x: t.x, y: t.y + 60, z: t.z };
    expect(courseHit(sites, start, { ...start, y: t.y }, 1, 1)?.target).toBe(t);
    expect(courseHit(sites, start, { ...start, y: t.y + 35 }, 1, 1)).toBeUndefined();
  }
});
it('catches a swept contact, ignores flyovers and finishes only once', () => {
  const t = sites.find((t) => t.id === 1)!;
  const p = { x: t.x, y: t.y + 2, z: t.z + 25 };
  expect(courseHit(sites, p, { ...p, z: p.z - 50 }, 0, 0.1)?.target).toBe(t);
  expect(
    courseHit(sites, { ...p, y: p.y + 100 }, { ...p, y: p.y + 100, z: p.z - 50 }, 0, 0.1),
  ).toBeUndefined();
  const run = new ArcRun(wide, wide.launchPad, DEFAULT_CAREER.levels, 0, {
    position: new Vector3(t.x, t.y + 2, t.z + 6),
    orientation: new Quaternion(),
  });
  run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
  expect(run.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
  expect(run.hit).toBe(t);
  expect(run.step(NEUTRAL_CONTROLS, 1 / 60)).toBeUndefined();
});
