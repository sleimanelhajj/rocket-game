import { afterEach, expect, it, vi } from 'vitest';
import { buildingKey } from '@/sim/world/building-damage';
import { readCampaign } from './campaign-save';
import { createCareerStore } from './career';

const strike = { x: -3300 - 73, y: 7, z: 43800 + 162, radius: 25, power: 1 };
const hit = { ...strike, full: false };
const lot = buildingKey(-3300 - 76, 43800 + 164);
const moved = buildingKey(-1550 - 76, 7600 + 164);
const old = {
  version: 4,
  cash: 321,
  best: 4001,
  vehicle: 2,
  completedIds: [1, 37],
  damage: [[lot, hit]],
  treeStrikes: [strike],
};
const translated = { ...strike, x: -1550 - 73, z: 7600 + 162 };

afterEach(() => vi.unstubAllGlobals());

it('translates only map data, keeping local metres and career fields', () => {
  const data = readCampaign(old);
  expect(data.damage.get(moved)).toEqual({ ...translated, full: false });
  expect(data.treeStrikes).toEqual([translated]);
  expect(data.career).toMatchObject({ cash: 321, best: 4001, vehicle: 2 });
  expect(data.completedIds).toEqual([1, 37]);
});

it('translates a civic office and village clock tower including fractional contact offsets', () => {
  const towerX = 360 + 64 * Math.sin(134 / 116) - 126;
  const office = buildingKey(-1740 + 76, 50400 + 356);
  const tower = buildingKey(towerX, 45400 + 134);
  const data = readCampaign({
    damage: [
      [office, { ...hit, x: -1663, z: 50756 }],
      [tower, { ...hit, x: towerX + 0.25, z: 45535 }],
    ],
  });
  expect(data.damage.get(buildingKey(-1550 + 76, 6600 + 356))).toMatchObject({ x: -1473, z: 6956 });
  expect(data.damage.get(buildingKey(towerX - 200, 6800 + 134))?.x).toBeCloseTo(towerX + 0.25 - 200);
});

it('preserves unknown, conflicting and already marked data', () => {
  const far = { ...strike, x: -55000, z: 3 };
  const data = readCampaign({
    ...old,
    damage: [
      [lot, hit],
      [moved, hit],
      ['4:8', hit],
    ],
    treeStrikes: [far],
  });
  expect([...data.damage.keys()]).toEqual([lot, moved, '4:8']);
  expect(data.treeStrikes).toEqual([far]);
  for (const mapRevision of [3, 4]) {
    const marked = readCampaign({ ...old, mapRevision });
    expect(marked.damage.get(lot)).toEqual(hit);
    expect(marked.treeStrikes).toEqual([strike]);
  }
});

it('migrates reset backups and marks subsequent saves without changing wallet version', () => {
  let raw = JSON.stringify({ version: 4, best: 4001, beforeReset: old });
  vi.stubGlobal('localStorage', {
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  });
  const store = createCareerStore();
  expect(store.undoReset()).toBe(true);
  expect(JSON.parse(raw)).toMatchObject({ version: 4, mapRevision: 6, cash: 321 });
  expect(store.resetProgress()).toBe(true);
  const reloaded = createCareerStore();
  expect(reloaded.undoReset()).toBe(true);
  expect(reloaded.damage.peek().get(moved)).toEqual({ ...translated, full: false });
  expect(reloaded.treeStrikes.peek()).toEqual([translated]);
});

it('keeps permanent IDs while translating contacts on standalone targets', () => {
  const barracks = { ...hit, x: 1453, z: 47701 };
  const data = readCampaign({
    damage: [
      ['target:4', barracks],
      ['target:17', hit],
    ],
    treeStrikes: [barracks],
  });
  expect(data.damage.get('target:4')).toEqual({ ...barracks, x: 483, z: 8621 });
  expect(data.treeStrikes[0]).toMatchObject({ x: 483, z: 8621 });
  expect(data.damage.get('target:17')).toEqual(hit);
});
it('does not move scars to a different model on the same village plot', () => {
  const x = 360 + 64 * Math.sin(41 / 116) - 36;
  const key = buildingKey(x, 45400 + 41);
  const houseHit = { ...hit, x, z: 45400 + 41 };
  expect(readCampaign({ damage: [[key, houseHit]] }).damage.get(key)).toEqual(houseHit);
});

it('translates the previous 30 km map without restoring retired vehicles', () => {
  const previous = { ...hit, x: -1650 - 73, z: 21900 + 162 };
  const data = readCampaign({
    ...old,
    mapRevision: 2,
    completedIds: [1, 31, 30],
    damage: [[buildingKey(-1650 - 76, 21900 + 164), previous]],
  });
  expect(data.damage.get(moved)).toEqual({ ...translated, full: false });
  expect(data.completedIds).toEqual([1, 44, 30]);
});

it('translates revision 3 scars while dropping retired objectives', () => {
  const key = buildingKey(-1300 - 76, 16300 + 164);
  const scar = { ...hit, x: -1373, z: 16462 };
  const campaign = readCampaign({
    ...old,
    mapRevision: 3,
    completedIds: [41, 1, 6, 16, 18, 25],
    damage: [[key, scar]],
    treeStrikes: [scar],
  });
  expect(campaign.damage.get(moved)).toEqual({ ...translated, full: false });
  expect(campaign.completedIds).toEqual([41, 1, 18]);
  expect(campaign.treeStrikes).toEqual([translated]);
});

it('moves only the relocated barracks in revision 4 saves', () => {
  const yard = { ...hit, x: 728, z: 8251 };
  const updated = readCampaign({
    ...old,
    mapRevision: 4,
    damage: [
      ['target:4', yard],
      [lot, hit],
    ],
    treeStrikes: [yard, strike],
  });
  expect(updated.damage.get('target:4')).toMatchObject({ x: 483, z: 8621 });
  expect(updated.damage.get(lot)).toEqual(hit);
  expect(updated.treeStrikes[0]).toMatchObject({ x: 483, z: 8621 });
  expect(updated.treeStrikes[1]).toEqual(strike);
});
