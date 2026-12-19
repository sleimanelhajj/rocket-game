import { regionFor, objectiveRule, protectSite, assessMission } from './campaign-regions';
import { TARGETS } from './target-course';
import { buildingKey, NO_DAMAGE } from '@/sim/world/building-damage';
it('uses mission order rather than legacy IDs to divide five contiguous regions', () => {
  expect(new Set(TARGETS.map((t) => regionFor(t.id))).size).toBe(5);
  expect(regionFor(41)).toBe(regionFor(3));
  expect(regionFor(41)).not.toBe(regionFor(4));
  expect(regionFor(44)).toBe('Region 4 / 5 · Northern airfield');
  expect(regionFor(24)).toBe(regionFor(7));
  expect(regionFor(39)).toBe('Region 5 / 5 · Fortress coast');
  expect(regionFor(30)).toContain('5');
  expect(objectiveRule(20)).toBe('direct');
  expect(objectiveRule(40)).toBe('direct');
  expect(objectiveRule(39)).toBe('standard');
});
it('requires a direct contact on precision missions and preserves credit on ordinary hits', () => {
  expect(assessMission(20, false, undefined, NO_DAMAGE)).toBe('direct');
  expect(assessMission(20, true, undefined, NO_DAMAGE)).toBeNull();
  expect(assessMission(1, false, undefined, NO_DAMAGE)).toBeNull();
});
it('excludes the goal itself and previously fallen neighbours from protection', () => {
  const site = { id: 12, x: 0, z: 0 };
  const item = (x: number) => ({ x, y: 0, z: 0, yaw: 0, model: 'Offices' });
  const city = { x: 0, z: 0, radius: 500, objects: [item(0), item(130), item(240), item(370)] };
  const landmark = protectSite(site, [city], NO_DAMAGE)!;
  expect(landmark.x).toBe(130);
  const damage = new Map([[buildingKey(130, 0), { x: 130, y: 0, z: 0, power: 2, radius: 150, full: true }]]);
  expect(assessMission(12, true, landmark, damage)).toBe('protect');
  expect(protectSite(site, [city], damage)?.x).toBe(240);
  expect(protectSite({ ...site, id: 1 }, [city], damage)).toBeUndefined();
});
