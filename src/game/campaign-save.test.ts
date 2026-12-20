// @vitest-environment jsdom
import { TRACKS } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import { readCampaign, STORAGE_KEY } from './campaign-save';
import { createCareerStore } from './career';

const firstHangar = [41, 1, 2, 3, 4, 11, 18, 12, 13, 37, 5, 17, 20, 38, 7];
const oldCourse = [...firstHangar, 24, 39, 40, 28, 42, 43, 30];
const old = { version: 4, mapRevision: 5, cash: 192, best: 9000, vehicle: 3, levels: { fuel: 25 } };
const next = (ids: readonly number[]) => TARGETS.find((t) => !ids.includes(t.id))?.id;

afterEach(() => localStorage.clear());

it('retains preview-only progress and undo without awarding a rocket win', () => {
  let store = createCareerStore(true);
  expect(store.switchChapter(true)).toBe(true);
  store.begin();
  store.finish({ targetId: 41 });
  const balance = store.career.value.cash;
  expect(balance).toBeGreaterThan(0);
  expect(createCareerStore().switchChapter(true)).toBe(false);
  store = createCareerStore(true);
  expect(store.sandboxUnlocked.value).toBe(false);
  expect(store.completedIds.value).toEqual([]);
  expect(store.career.value.cash).toBe(0);
  expect(store.droneCompleted.value).toBe(1);
  expect(store.resetProgress()).toBe(true);
  store = createCareerStore(true);
  expect(store.droneCompleted.value).toBe(0);
  expect(store.undoReset()).toBe(true);
  expect(store.switchChapter(true)).toBe(true);
  expect(store.career.value.cash).toBe(balance);
  expect(store.completedIds.value).toEqual([41]);
});

it('keeps each chapter’s wallet, clears and damage through switches, reload and undo', () => {
  expect(createCareerStore().switchChapter(true)).toBe(false);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...old, completedIds: oldCourse }));
  let store = createCareerStore();
  const island = store.career.value;
  const ids = store.completedIds.value;
  expect(store.switchChapter(true)).toBe(true);
  expect(store.drone.value).toBe(true);
  expect(store.career.value).toMatchObject({ cash: 0, vehicle: 0, drone: true });
  expect(store.completedIds.value).toEqual([]);
  const strike = { x: 480, y: 8, z: 8620, radius: 25, power: 1 };
  const damage = new Map([['target:4', { ...strike, full: false }]]);
  store.begin();
  expect(store.switchChapter(false)).toBe(false);
  store.advance(100);
  store.collectRing();
  store.finish({ targetId: 41, damage, treeStrikes: [strike] });
  expect(store.earned.value).toBe(20 + TARGETS[0]!.reward);
  expect(store.buy('fuel')).toBe(true);
  const drone = store.career.value;
  expect(drone.cash).toBe(store.earned.value - 10);
  expect(store.switchChapter(false)).toBe(true);
  expect(store.grantReward('distance')).toBe(false);
  expect(store.distance.value).toBe(0);
  expect(store.career.value).toEqual(island);
  expect(store.completedIds.value).toEqual(ids);
  expect(store.damage.value.size).toBe(0);
  expect(store.treeStrikes.value).toEqual([]);
  expect(store.buy('fuel')).toBe(true);
  const purchased = store.career.value;
  expect(localStorage.length).toBe(1);
  store = createCareerStore();
  expect(store.drone.value).toBe(false);
  expect(store.droneCompleted.value).toBe(1);
  expect(store.switchChapter(true)).toBe(true);
  expect(store.career.value).toEqual(drone);
  expect(store.resetProgress()).toBe(true);
  expect(store.drone.value).toBe(false);
  expect(store.switchChapter(true)).toBe(false);
  store = createCareerStore();
  expect(store.droneCompleted.value).toBe(0);
  expect(readCampaign(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).desert.career).toMatchObject({
    best: 100,
    cash: 0,
    vehicle: 0,
    levels: { fuel: 0 },
  });
  expect(store.undoReset()).toBe(true);
  expect(store.career.value).toEqual(purchased);
  expect(store.switchChapter(true)).toBe(true);
  expect(store.career.value).toEqual(drone);
  expect(store.completedIds.value).toEqual([41]);
  expect(store.damage.value).toEqual(damage);
  expect(store.treeStrikes.value).toEqual([strike]);
});

it('buys every drone and restores the seven tracks at each gate', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...old, completedIds: oldCourse }));
  let store = createCareerStore();
  expect(store.switchChapter(true)).toBe(true);
  store.begin();
  store.advance(2000000);
  store.finish();
  for (const [index, cap] of [8, 16, 24, 32, 36, 40].entries()) {
    expect(store.career.value.vehicle).toBe(index);
    expect(store.buyVehicle()).toBe(false);
    for (const track of TRACKS) {
      const limit = track === 'structure' ? [0, 0, 1, 1, 2, 2][index]! : cap;
      for (let level = store.career.value.levels[track]; level < limit; level++) {
        expect(store.buy(track)).toBe(true);
      }
      expect(store.buy(track)).toBe(false);
    }
    expect(store.buyNuclear()).toBe(index === 5);
    expect(store.buyVehicle()).toBe(index < 5);
    const profile = store.career.value;
    store = createCareerStore();
    expect(store.career.value.cash).toBe(old.cash);
    expect(store.switchChapter(true)).toBe(true);
    expect(store.career.value).toEqual(profile);
  }
});

it('imports only earned demo ownership and compatible upgrades without inventing course clears', () => {
  const desert = {
    owned: 5,
    vehicle: 0,
    parked: { speed: 2, control: 4 },
    completedIds: [0, 1, 2, 4],
    cash: 37,
  };
  expect(readCampaign({ ...old, desert }).desert.career.cash).toBe(0);
  expect(readCampaign({ ...old, completedIds: oldCourse, desert }).desert).toMatchObject({
    career: { drone: true, cash: 37, vehicle: 1, levels: { propulsion: 10, controls: 8 } },
    completedIds: [],
  });
});

it('validates drone finale gear independently from the island fleet', () => {
  const desert = { drone: true, vehicle: 5, levels: { warhead: 40 }, nuclearOwned: true };
  const data = { ...old, completedIds: oldCourse, desert };
  expect(readCampaign(data).desert.career).toMatchObject(desert);
  expect(
    readCampaign({ ...data, desert: { ...desert, vehicle: 4 } }).desert.career.nuclearOwned,
  ).toBeUndefined();
});

it('keeps the next mission and wallet after Northgate without awarding a hangar bonus', () => {
  const completedIds = [...firstHangar, 24];
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...old, completedIds }));
  const store = createCareerStore();
  expect(store.completedIds.value).toEqual([...firstHangar, 44, 24]);
  expect(next(store.completedIds.value)).toBe(39);
  expect(store.career.value).toMatchObject({ cash: 192, best: 9000, vehicle: 3, levels: { fuel: 25 } });
  store.begin();
  store.finish({ targetId: 44 });
  expect(store.targetBonus.value).toBe(0);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ cash: 192, mapRevision: 6 });
  expect(createCareerStore().completedIds.value).toEqual(store.completedIds.value);
});

it('keeps the new hangar playable and paid exactly once after the first hangar', () => {
  const earlier = readCampaign({ ...old, completedIds: firstHangar.slice(0, -1) });
  expect(next(earlier.completedIds)).toBe(7);
  expect(earlier.completedIds).not.toContain(44);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...old, completedIds: firstHangar }));
  const store = createCareerStore();
  expect(next(store.completedIds.value)).toBe(44);
  store.begin();
  store.finish({ targetId: 44 });
  const reward = TARGETS.find((t) => t.id === 44)!.reward;
  expect(store.targetBonus.value).toBe(reward);
  const restored = createCareerStore();
  expect(next(restored.completedIds.value)).toBe(24);
  restored.begin();
  restored.finish({ targetId: 44 });
  expect(restored.career.value.cash).toBe(old.cash + reward);
});

it('preserves completed careers and sandbox access through reset and undo', () => {
  const beforeReset = { ...old, vehicle: 4, completedIds: oldCourse };
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: 4, mapRevision: 5, best: old.best, beforeReset }),
  );
  const store = createCareerStore();
  expect(store.completedIds.value).toEqual([]);
  expect(store.undoReset()).toBe(true);
  expect(store.completedIds.value).toEqual([...firstHangar, 44, ...oldCourse.slice(firstHangar.length)]);
  expect(next(store.completedIds.value)).toBeUndefined();
  expect(createCareerStore().completedIds.value).toContain(30);
  expect(store.career.value.cash).toBe(old.cash);
});

it('migrates only pre-insertion careers and leaves the revision 5 map intact', () => {
  const strike = { x: 480, y: 8, z: 8620, radius: 25, power: 1 };
  const hit = { ...strike, full: false };
  const data = readCampaign({
    ...old,
    completedIds: [7, 24],
    damage: [['target:4', hit]],
    treeStrikes: [strike],
  });
  expect(data.damage.get('target:4')).toEqual(hit);
  expect(data.treeStrikes).toEqual([strike]);
  expect(data.completedIds).toEqual([7, 44, 24]);
  expect(readCampaign({ version: 3, completedIds: [7, 24] }).completedIds).toEqual([7, 44, 24]);
  expect(readCampaign({ ...old, completedIds: [24] }).completedIds).toEqual([24]);
  expect(readCampaign({ ...old, mapRevision: 6, completedIds: [7, 24] }).completedIds).toEqual([7, 24]);
});
