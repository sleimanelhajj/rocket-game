import { readFileSync } from 'node:fs';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from './index';
import { courseHit, onCourseSite, targetPose } from './target-course';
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

it('places 10 distinct rewards on dry land on both sides up to 60 km, preserving Play', () => {
  expect(sites).toHaveLength(10);
  expect(new Set(sites.map((t) => t.id)).size).toBe(10);
  expect(sites.map((t) => Math.round(t.range))).toEqual([
    350, 1059, 2071, 4538, 11261, 19932, 36368, 36368, 36357, 60384,
  ]);
  expect(sites.map((t) => t.reward)).toEqual([
    180, 1350, 6600, 10500, 36000, 51000, 67500, 112500, 112500, 180000,
  ]);
  expect(Math.min(...sites.map((t) => t.x))).toBeLessThan(-8000);
  expect(Math.max(...sites.map((t) => t.x))).toBeGreaterThan(8000);
  expect(sites.map((t) => t.reward)).toEqual([...sites.map((t) => t.reward)].sort((a, b) => a - b));
  for (const site of sites) {
    expect(site.y).toBeGreaterThan(wide.seaLevel);
    expect(wide.groundHeightAt(site.x, site.z)).toBeCloseTo(site.y, 1);
    expect(onCourseSite(sites, site.x, site.z)).toBe(true);
  }
  expect(grid.heights.every((v, i) => v === original[i])).toBe(true);
  expect(onCourseSite(sites, 0, 0)).toBe(false);
});
it('supports the entire first prop after grading the neighbouring site', () => {
  const t = sites[0]!;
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
  expect(base).toMatchObject({ east: 1450, north: 4300, x: 1450, z: 47700 });
  expect(base.y).toBeCloseTo(481.78, 2);
  for (const x of [-47, 47])
    for (const z of [-36, 36]) expect(wide.groundHeightAt(base.x + x, base.z + z)).toBeCloseTo(base.y, 2);
});

it('connects both truck starts to the existing gate, stops short of it and never wraps', () => {
  const traffic = sites.filter((t) => t.road);
  const base = sites.find((t) => t.model === 'Barracks')!;
  expect(traffic).toHaveLength(2);
  for (const t of traffic) {
    expect(targetPose(t, 0)).toMatchObject({ x: t.x, y: t.y, z: t.z });
    const route = t.route!;
    const side = t.road === 'valley' ? -1 : 1;
    expect(route.rows.at(-1)).toMatchObject({ x: base.x + 3 * side, z: base.z + 36, halfWidth: 3 });
    const stopped = targetPose(t, route.durationS);
    expect(stopped.x).toBeCloseTo(base.x + 3 * side);
    expect(stopped.z).toBeCloseTo(base.z + 48);
    expect(stopped.y).toBeCloseTo(base.y, 2);
    expect(targetPose(t, route.durationS * 3)).toEqual(stopped);
    expect(targetPose(t, -1)).toEqual(targetPose(t, 0));
    expect(targetPose(t, 4)).not.toEqual(targetPose(t, 0));
    for (let i = 0; i <= 100; i++) {
      const seconds = (route.durationS * i) / 100;
      const { x, y, z, yaw, pitch } = targetPose(t, seconds);
      expect(wide.groundHeightAt(x, z)).toBeCloseTo(y, 2);
      expect(y).toBeGreaterThan(wide.seaLevel);
      expect(Number.isFinite(yaw) && Number.isFinite(pitch)).toBe(true);
      expect(onCourseSite(sites, x, z)).toBe(true);
      expect(courseHit(sites, { x, y: y + 8, z }, { x, y, z }, seconds, seconds)?.target).toBe(t);
    }
    expect(courseHit(sites, { ...stopped, y: stopped.y + 2 }, stopped, 0, 0)).toBeUndefined();
  }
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
  expect(ridge.y).toBeCloseTo(171.93, 0);
  expect(sites.find((t) => t.road === 'valley')!.y).toBeCloseTo(70.96, 0);
  const rows = ridge.route!.rows;
  const heights = rows.slice(0, Math.floor(rows.length / 2)).map((r) => r.y);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(35);
});
it('uses the road elevation at the moving prop for the impact effect', () => {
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
  const t = sites[0]!;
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
