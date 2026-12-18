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
import { DEFAULT_CAREER } from '@/config/career';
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

it('places 40 distinct rewards on dry land up to the final base at 30 km, preserving Play', () => {
  expect(sites).toHaveLength(40);
  expect(sites[0]).toMatchObject({ id: 41, model: 'Scout', reward: 90, north: 120, east: 0 });
  expect(new Set(sites.map((t) => t.id)).size).toBe(40);
  expect(sites.map((t) => Math.round(t.range))).toEqual([
    120, 350, 781, 849, 1154, 1563, 1667, 2269, 3168, 3518, 4420, 4461, 4475, 5630, 5661, 7732, 7772, 7566,
    8772, 9966, 11105, 12270, 13487, 13527, 13326, 13518, 18184, 18185, 16433, 18173, 20020, 20060, 19887,
    19699, 23903, 23942, 23755, 24390, 28754, 30000,
  ]);
  expect(sites.at(-1)).toMatchObject({ name: 'Marshal Voss’s base', range: 30000 });
  expect(sites.map((t) => t.reward)).toEqual([
    90, 180, 350, 1350, 6600, 3400, 4200, 10500, 6100, 7600, 9400, 9600, 9900, 18000, 13500, 15800, 16000,
    16500, 18000, 25500, 22500, 25000, 27500, 28000, 28500, 30500, 33750, 56250, 33000, 56250, 41000, 41500,
    42000, 44500, 48000, 48500, 49000, 51500, 90000, 120000,
  ]);
  expect(Math.min(...sites.map((t) => t.x))).toBeLessThan(-5000);
  expect(Math.max(...sites.map((t) => t.x))).toBeGreaterThan(8000);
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
  for (const x of [-285, 285])
    for (const z of [-30, 140]) {
      expect(wide.groundHeightAt(apron.x + x, apron.z + z)).toBeCloseTo(apron.y, 2);
      expect(onCourseSite(sites, apron.x + x, apron.z + z)).toBe(true);
    }
  const base = sites.find((t) => t.model === 'Barracks')!;
  expect(base).toMatchObject({ east: 725, north: 2150, x: 725, z: 23850 });
  expect(base.y).toBeGreaterThan(wide.seaLevel);
  for (const x of [-47, 47])
    for (const z of [-36, 36]) expect(wide.groundHeightAt(base.x + x, base.z + z)).toBeCloseTo(base.y, 2);
});

it('moves four trucks and the Scout while keeping static landmarks fixed', () => {
  const base = sites.find((t) => t.model === 'Barracks')!;
  expect(sites.filter((t) => t.route)).toHaveLength(2);
  expect(sites.filter((t) => t.model === 'Truck')).toHaveLength(4);
  for (const t of sites) {
    const pose = targetPose(t, 0);
    expect(pose).toMatchObject({ x: t.x, y: t.y, z: t.z });
    if (t.model !== 'Truck' && t.model !== 'Scout') {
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
it('follows the distant hills on the ridge approach without moving either start', () => {
  const ridge = sites.find((t) => t.road === 'ridge')!;
  expect(ridge.y).toBeCloseTo(95.37, 0);
  expect(sites.find((t) => t.road === 'valley')!.y).toBeCloseTo(65, 0);
  const rows = ridge.route!.rows;
  const heights = rows.slice(0, Math.floor(rows.length / 2)).map((r) => r.y);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(35);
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
it('keeps the bays open, distinguishes both jets, the hangar and empty ground', () => {
  for (const t of sites.filter((t) => t.model.startsWith('Jet') || t.model === 'Hangar')) {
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
