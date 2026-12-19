import { readFileSync } from 'node:fs';
import { TARGETS } from '@/config/target-course';
import { civilianPlots, plotBuildings, STRUCTURE_BOXES } from '@/config/civilian-sites';
import { CITY_BOXES, CITY_FOOTPRINT, citySites } from '@/config/city-sites';
import { buildingKey, damageAfter, damagedTarget, NO_DAMAGE, RUBBLE_HEIGHT } from './building-damage';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from './index';
import { createStructureContact } from './structure-contact';
import { courseHit, targetPose } from './target-course';

const read = (file: string) => readFileSync('public/assets/terrain/' + file);
const bytes = (file: string) => new Uint8Array(read(file)).buffer;
const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
const world = createDistanceWorld(
  createWorldFromHeightmap(
    meta,
    parseHeightmapAsset(meta, bytes('island-01.u16')),
    parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes(meta.masks!.file)),
  ),
);
const contact = createStructureContact(world);

it('opens with a village tower between the barracks and distant relay and ties commander plots to the launch site', () => {
  expect(TARGETS.slice(0, 7).map((t) => t.model)).toEqual([
    'Scout',
    'Tank',
    'Radar',
    'Truck',
    'Barracks',
    'Command',
    'Radar',
  ]);
  expect(TARGETS.slice(7, -3).every((t) => !['Truck', 'Scout', 'Radar', 'Tank'].includes(t.model))).toBe(
    true,
  );
  expect(TARGETS.filter((t) => t.plot).every((t) => t.plot?.includes('launch site'))).toBe(true);
  expect(TARGETS.reduce((total, t) => total + t.reward, 0)).toBe(2110);
  expect(TARGETS.filter((t) => t.model === 'Barracks')).toHaveLength(2);
  expect(TARGETS.some((t) => t.id === 29)).toBe(false);
  expect(readFileSync('public/assets/intel/Command.webm').readUInt32BE(0)).toBe(0x1a45dfa3);
});

it('uses actual village and office lots, including contacts, demolition and subsequent rubble', () => {
  const sites = world.targets!.filter((t) => t.model === 'Command');
  expect(sites.filter((t) => t.briefing === 'Research')).toHaveLength(1);
  expect(sites.filter((t) => t.briefing === 'CityHQ')).toHaveLength(2);
  expect(sites.length).toBe(7);
  const commanders = world.targets!.filter((t) => t.plot);
  expect(commanders).toHaveLength(5);
  expect(commanders[0]).toMatchObject({ id: 11, briefing: 'host36' });
  expect(commanders[0]!.x).toBeLessThan(world.launchPad.x);
  expect(
    commanders
      .slice(1)
      .every((t) => citySites(world).some((c) => c.objects.some((o) => o.x === t.x && o.z === t.z))),
  ).toBe(true);
  expect(
    citySites(world)
      .flatMap((c) => c.objects)
      .filter((o) => CITY_BOXES[o.model]![1] > 6).length,
  ).toBe(2714);
  for (const clip of ['CityHQ', 'Research', 'host36'])
    expect(readFileSync('public/assets/intel/' + clip + '.webm').readUInt32BE(0)).toBe(0x1a45dfa3);
  const buildings = [...citySites(world).flatMap((c) => c.objects), ...civilianPlots.flatMap(plotBuildings)];
  for (const site of sites) {
    const lot = buildings.find((p) => Math.hypot(p.x - site.x, p.z - site.z) < 0.01);
    expect(lot, site.name).toBeDefined();
    if (site.briefing === 'CityHQ' || site.briefing === 'Research') {
      expect(damageAfter(world, NO_DAMAGE, site, 240, 2, site).size, site.name).toBeGreaterThan(15);
    }
    expect(site.size).toEqual(STRUCTURE_BOXES[lot!.model] ?? CITY_BOXES[lot!.model]);
    const a = { ...site, y: site.y + 230 };
    const hit = courseHit([site], a, site, 0, 0.01)!;
    expect(hit.at).toBeCloseTo(contact(a, site), 7);
    const map = damageAfter(world, NO_DAMAGE, { ...site, y: site.y + site.size[1] }, 10, 1, hit.target);
    expect(map.get(buildingKey(site.x, site.z))?.full).toBe(true);
    expect(damagedTarget(site, map).size[1]).toBe(RUBBLE_HEIGHT);
  }
});

it('spreads 11 missions across all eleven cities and keeps all 20 contact volumes live', () => {
  const sites = world.targets!;
  const districts = citySites(world).map((city) =>
    sites.filter(
      (t) => Math.abs(t.x - city.x) <= CITY_FOOTPRINT[0] && Math.abs(t.z - city.z) <= CITY_FOOTPRINT[1],
    ),
  );
  expect(districts).toHaveLength(11);
  expect(districts.every((goals) => goals.length > 0)).toBe(true);
  expect(districts.flat()).toHaveLength(11);
  for (const site of sites) {
    const pose = targetPose(site, 2);
    const from = { ...pose, y: pose.y + site.size[1] + 2 };
    expect(courseHit([site], from, pose, 2, 2.01)?.target.id, site.name).toBe(site.id);
  }
});

it('lets a later flight pass through the demolished upper floors of an intervening block', () => {
  const goal = world.targets!.find((t) => t.briefing === 'CityHQ')!;
  const city = citySites(world).find((c) => c.objects.some((o) => o.x === goal.x && o.z === goal.z))!;
  const block = city.objects.find((o) => o.x === goal.x && o.z > goal.z && CITY_BOXES[o.model]![1] > 10)!;
  const from = { ...block, z: block.z + 18, y: block.y + 7 };
  const to = { ...block, z: block.z - 18, y: from.y };
  expect(contact(from, to)).toBeLessThan(1);
  const damage = damageAfter(world, NO_DAMAGE, { ...block, y: from.y }, 10, 1);
  expect(damage.get(buildingKey(block.x, block.z))?.full).toBe(true);
  expect(damage.has(buildingKey(goal.x, goal.z))).toBe(false);
  expect(createStructureContact({ ...world, damage })(from, to)).toBe(Infinity);
});
