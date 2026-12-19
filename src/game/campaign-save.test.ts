// @vitest-environment jsdom
import { TARGETS } from '@/config/target-course';
import { readCampaign, STORAGE_KEY } from './campaign-save';
import { createCareerStore } from './career';

const firstHangar = [41, 1, 2, 3, 4, 11, 18, 12, 13, 37, 5, 17, 20, 38, 7];
const oldCourse = [...firstHangar, 24, 39, 40, 28, 42, 43, 30];
const old = { version: 4, mapRevision: 5, cash: 192, best: 9000, vehicle: 3, levels: { fuel: 25 } };
const next = (ids: readonly number[]) => TARGETS.find((t) => !ids.includes(t.id))?.id;

afterEach(() => localStorage.clear());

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
