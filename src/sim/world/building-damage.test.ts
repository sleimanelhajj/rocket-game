import { civilianPlots, plotBuildings } from '@/config/civilian-sites';
import { damageAfter, buildingKey, readDamage, NO_DAMAGE } from './building-damage';
import { createStructureContact } from './structure-contact';
const village = plotBuildings(civilianPlots[0]!)[0]!;
const world = {
  source: 'authored',
  halfExtent: 100000,
  seaLevel: -1,
  groundHeightAt: () => 0,
  cities: [
    {
      name: 'test',
      radius: 320,
      x: 0,
      z: 0,
      objects: [{ model: 'Tower', x: 0, y: 0, z: 0, yaw: 0 }],
      walkers: [],
      roads: [],
    },
  ],
};
it('retains partial damage, never resurrects a tower and removes phantom roof contacts', () => {
  const roof = { x: 8, y: 72, z: 0 };
  const key = buildingKey(0, 0);
  const one = damageAfter(world, NO_DAMAGE, roof, 10, 1);
  expect(one.get(key)?.full).toBe(false);
  const two = damageAfter(world, one, roof, 10, 1);
  expect(two.get(key)?.full).toBe(true);
  expect(damageAfter(world, two, roof, 10, 1)).toBe(two);
  const test = createStructureContact({ ...world, damage: two });
  expect(test(roof, { ...roof, y: 6 })).toBe(Infinity);
  expect(test(roof, { ...roof, y: 0 })).toBeLessThan(1);
  expect(readDamage(JSON.parse(JSON.stringify([...two])))).toEqual(two);
  expect(
    readDamage([
      ['bad', { x: 'a' }],
      [key, { ...two.get(key), radius: 1e8 }],
    ]),
  ).toEqual(NO_DAMAGE);
});
it('includes villages without loading any render assets and ignores empty ground', () => {
  expect(damageAfter(world, NO_DAMAGE, { x: 1e4, z: 6e3, y: 0 }, 10, 1)).toBe(NO_DAMAGE);
  const one = damageAfter(world, NO_DAMAGE, { ...village, y: 0 }, 10, 1);
  expect(one.get(buildingKey(village.x, village.z))?.full).toBe(true);
});

it('leaves the outer wave as lasting chips, even after a second graze', () => {
  const at = { x: 550, y: 0, z: 0 };
  const first = damageAfter(world, NO_DAMAGE, at, 720, 2);
  expect(first.get(buildingKey(0, 0))?.full).toBe(false);
  expect(readDamage([...first])).toEqual(first);
  expect(damageAfter(world, first, at, 720, 2).get(buildingKey(0, 0))?.full).toBe(false);
});
