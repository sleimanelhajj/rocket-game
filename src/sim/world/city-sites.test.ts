import { readFileSync } from 'node:fs';
import { CITY_BOXES, citySites } from '@/config/city-sites';
import { civilianPlots } from '@/config/civilian-sites';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from './index';
import { damageAfter, buildingKey, NO_DAMAGE } from './building-damage';
import { createStructureContact } from './structure-contact';
import { onCourseSite } from './target-course';
import { nearRoad } from './course-roads';
import { ArcRun } from '@/sim/arc-run';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { Quaternion, Vector3 } from 'three';

const read = (file: string) => readFileSync('public/assets/terrain/' + file);
const bytes = (file: string) => new Uint8Array(read(file)).buffer;
const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
const island = createWorldFromHeightmap(
  meta,
  parseHeightmapAsset(meta, bytes('island-01.u16')),
  parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes(meta.masks!.file)),
);
const world = createDistanceWorld(island);
const sites = citySites(world);
const targets = world.targets ?? [];

it('links each expanded district to the highway network and keeps one goal per city', () => {
  const links = sites.flatMap((city) => city.links ?? []);
  expect(links).toHaveLength(14);
  expect(links.filter((link) => link.bounds.minX < -750 && link.bounds.maxX > 750)).toHaveLength(3);
  expect(links.some((link) => nearRoad(link, -285, 2512))).toBe(true);
  expect(links.some((link) => nearRoad(link, -285, 7484))).toBe(true);
  expect(links.some((link) => nearRoad(link, 187, 6384))).toBe(true);
  expect(links.some((link) => nearRoad(link, -269, 1084))).toBe(true);
  expect(new Set(sites.map((city) => JSON.stringify(city.blocks))).size).toBe(11);
  for (const city of sites)
    expect(city.blocks!.filter((b) => Math.abs(b.dx) > 320 && Math.abs(b.dz) > 300).length).toBeLessThan(4);

  for (const city of sites) {
    expect(
      targets.filter((t) => Math.abs(t.x - city.x) <= 665 && Math.abs(t.z - city.z) <= 400),
    ).toHaveLength(1);
    expect(city.objects.filter((o) => Math.abs(o.x - city.x) > 448).length).toBeGreaterThan(40);
    expect(new Set(city.roads.filter((r) => r.width > r.depth).map((r) => r.width)).size).toBeGreaterThan(2);
    expect(
      links.some((route) =>
        [route.rows[0]!, route.rows.at(-1)!].some((p) => Math.hypot(p.x - city.x, p.z - city.z) < 670),
      ),
    ).toBe(true);
  }
  for (const link of links)
    for (const row of link.rows) {
      expect(row.y).toBeGreaterThan(world.seaLevel);
      expect(Math.abs(Math.tan(row.pitch))).toBeLessThan(0.36);
      expect(world.roadClearance?.(row.x, row.z)).toBe(true);
    }
});

it('ends a flight on a building without credit when the career only supplies its active objective', () => {
  const [first] = targets;
  if (!first) throw Error('Missing first objective');
  for (const site of sites) {
    const tower = site.objects.find((o) => o.model === 'Tower');
    if (!tower) throw Error(site.name);
    const run = new ArcRun(
      { ...world, targets: [first] },
      world.launchPad,
      { ...DEFAULT_CAREER.levels, radius: 40 },
      0,
      {
        position: new Vector3(tower.x, tower.y + 30, tower.z),
        orientation: new Quaternion(),
      },
    );
    run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
    expect(run.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
    expect(run.hit).toBeNull();
  }
});

it('reserves eleven level city grids clear of existing villages, traffic and shore', () => {
  expect(citySites(island)).toEqual([]);
  expect(sites).toHaveLength(11);
  expect(sites.slice(0, 5).map((s) => s.name)).toEqual([
    'Kilbrae',
    'Strathmore',
    'Dunrock',
    'Glenhaven',
    'Alderwick',
  ]);
  const density = new Set<number>();
  for (const site of sites) {
    const goal = targets.find((t) => t.city && t.name.startsWith(site.name));
    if (goal) expect(site).toMatchObject({ x: goal.x, z: goal.z });
    expect(site.roads.some((r) => r.plaza)).toBe(true);
    expect(civilianPlots.every((p) => Math.hypot(p.x - site.x, p.z - site.z) > site.radius + 400)).toBe(true);
    expect(targets.every((t) => !t.route || !nearRoad(t.route, site.x, site.z, site.radius))).toBe(true);
    const lots = site.objects.filter((o) => CITY_BOXES[o.model]![1] > 6);
    expect(lots.length, site.name).toBeGreaterThan(150);
    expect(lots.filter((o) => CITY_BOXES[o.model]![1] >= 124).length, site.name).toBeGreaterThanOrEqual(6);
    for (const name of ['Pinnacle', 'Crown']) {
      const b = lots.find((o) => o.model === name)!;
      const at = { ...b, y: b.y + 90 };
      const damage = damageAfter(world, NO_DAMAGE, at, 20, 1);
      expect(damage.get(buildingKey(b.x, b.z))?.full).toBe(true);
      expect(createStructureContact({ ...world, damage })(at, at)).toBe(Infinity);
    }
    density.add(lots.length);
    for (const r of site.roads) {
      for (const dx of [-1, 1])
        for (const dz of [-1, 1]) {
          const x = r.x + (dx * r.width) / 2,
            z = r.z + (dz * r.depth) / 2;
          expect(world.groundHeightAt(x, z)).toBeCloseTo(site.objects[0]!.y, 3);
          expect(onCourseSite(targets, x, z)).toBe(true);
        }
    }
  }
  expect(density.size).toBeGreaterThanOrEqual(4);
});

it('keeps each static contact after clearing the course, with open avenues and sidewalks', () => {
  const cleared = { ...world, targets: [] };
  const contact = createStructureContact(cleared);
  expect(citySites(cleared)).toEqual(sites);
  const models = new Set<string>();
  for (const site of sites) {
    const { x, z } = site;
    const y = world.groundHeightAt(x, z) + 1;
    expect(contact({ x, y, z: z + 220 }, { x, y, z: z - 220 })).toBe(Infinity);
    expect(site.walkers.length).toBeGreaterThan(10);
    for (const w of site.walkers) {
      expect(contact({ x: w.x, z: w.z, y }, { x: w.x + w.dx, z: w.z + w.dz, y })).toBe(Infinity);
    }
    const footprints = site.objects.map((o) => {
      const box = CITY_BOXES[o.model];
      if (!box) throw Error(o.model);
      models.add(o.model);
      const [w, h, d] = box;
      const width = Math.abs(Math.cos(o.yaw)) > 0.5 ? w : d;
      const depth = width === w ? d : w;
      expect(o.y).toBeGreaterThan(world.seaLevel);
      for (const dx of [-1, 1])
        for (const dz of [-1, 1]) {
          expect(world.groundHeightAt(o.x + (dx * width) / 2, o.z + (dz * depth) / 2)).toBeCloseTo(o.y, 3);
        }
      expect(contact({ ...o, y: o.y + 200 }, o)).toBeCloseTo(1 - h / 200, 4);
      return { ...o, width, depth };
    });
    for (const [i, a] of footprints.entries()) {
      const overlaps = footprints
        .slice(i + 1)
        .filter(
          (b) => 2 * Math.abs(a.x - b.x) < a.width + b.width && 2 * Math.abs(a.z - b.z) < a.depth + b.depth,
        );
      expect(overlaps).toEqual([]);
    }
  }
  expect([...models].sort()).toEqual(Object.keys(CITY_BOXES).sort());
});
