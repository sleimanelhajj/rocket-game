import {
  canBuyVehicle,
  DEFAULT_CAREER,
  impactPower,
  impactRadius,
  nextVehicle,
  PRICES,
  trackCap,
  TRACKS,
  upgradeProgress,
  VEHICLES,
} from '@/config/career';
import * as portal from './portal';
import { createCareerStore } from './career';

let saved: string | null;
beforeEach(() => {
  saved = null;
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_key: string, data: string) => {
      saved = data;
    },
  });
  vi.useFakeTimers();
  vi.setSystemTime(new Date(1970, 0, 2, 12));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('forwards exactly the local write to the optional portal adapter', () => {
  const send = vi.spyOn(portal, 'savePortalCareer');
  const store = createCareerStore();
  store.begin();
  store.advance(100);
  store.finish({});
  expect(send).toHaveBeenCalledWith(saved);
  expect(send).toHaveBeenCalledOnce();
});
it('keeps the impact milestones and revised budgets with eight distinct purchases per vehicle', () => {
  for (let level = 1; level <= 40; level++) {
    expect(impactPower(level)).toBeCloseTo(1 + level * 0.025);
    expect(impactRadius(level)).toBeGreaterThan(impactRadius(level - 1));
  }
  expect(impactRadius(28)).toBe(95);
  for (const track of ['warhead', 'radius'] as const) {
    expect(VEHICLES.map(({ cap }) => PRICES[track].slice(cap - 8, cap).reduce((a, b) => a + b, 0))).toEqual([
      120, 360, 800, 13600, 13600,
    ]);
  }
});

it.each([false, true])('migrates v3 Sejjil levels exactly once (undo %s)', (undo) => {
  const old = { vehicle: 3, cash: 81, completedIds: [1, 20], levels: { fuel: 30, warhead: 4, radius: 3 } };
  saved = JSON.stringify({ version: 3, best: 100, ...(undo ? { beforeReset: old } : old) });
  const s = createCareerStore();
  if (undo) expect(s.undoReset()).toBe(true);
  expect(s.career.value).toMatchObject({
    vehicle: 3,
    best: 100,
    cash: 81,
    levels: { fuel: 30, warhead: 32, radius: 24 },
  });
  expect(s.completedIds.value).toEqual([1, 20]);
  s.begin();
  s.finish();
  expect(JSON.parse(saved!).version).toBe(4);
  expect(createCareerStore().career.value).toEqual(s.career.value);
});

it('requires every vehicle cap in order, charges for each vehicle and keeps permanent levels', () => {
  const s = createCareerStore();
  s.begin();
  s.advance(1_452_340);
  s.finish();
  expect(VEHICLES.map((v) => v.name)).toEqual(['122mm', 'Tomahawk', 'Khorramshahr', 'Sejjil', 'Sarmat']);
  expect(impactPower(0)).toBe(1);
  expect(impactPower(40)).toBe(2);
  expect([0, 8, 16, 24, 32, 40].map(impactRadius)).toEqual([0, 12, 30, 65, 125, 240]);
  let count = 0;
  for (const [index, v] of VEHICLES.entries()) {
    const profile = s.career.value;
    expect(profile.vehicle).toBe(index);
    expect(VEHICLES[profile.vehicle]).toBe(v);
    expect(s.buyVehicle()).toBe(false);
    for (const t of TRACKS) {
      const cap = trackCap(profile, t);
      expect(cap).toBe(t === 'structure' ? [0, 0, 1, 1, 2][index] : 8 * (index + 1));
      for (let i = profile.levels[t]; i < cap; i++) {
        expect(s.buyVehicle()).toBe(false);
        const cash = s.career.value.cash;
        expect(s.buy(t)).toBe(true);
        expect(cash - s.career.value.cash).toBe(PRICES[t][i]);
        count++;
      }
      expect(s.buy(t)).toBe(false);
    }
    const current = s.career.value;
    const next = nextVehicle(current);
    expect(upgradeProgress(current).remaining).toBe(0);
    expect(canBuyVehicle(current)).toBe(next !== null);
    if (next) expect(canBuyVehicle({ ...current, cash: next.price - 1 })).toBe(false);
    s.begin();
    expect(s.buyVehicle()).toBe(false);
    s.finish();
    expect(s.buyVehicle()).toBe(!!next);
    expect(s.career.value.levels).toEqual(current.levels);
    expect(s.career.value.cash).toBe(current.cash - (next?.price ?? 0));
    expect(createCareerStore().career.value).toEqual(s.career.value);
  }
  expect(s.career.value.cash).toBe(0);
  expect(count).toBe(242);
  const last = s.career.value;
  expect(s.resetProgress()).toBe(true);
  expect(s.career.value).toEqual({ ...DEFAULT_CAREER, best: last.best });
  const reset = createCareerStore();
  expect(reset.undoReset()).toBe(true);
  expect(reset.career.value).toEqual(last);
});

it('locks headquarters until the final vehicle and preserves old cleared IDs', () => {
  saved = JSON.stringify({ version: 2, completedIds: [1, 3, 30], vehicle: 4 });
  const s = createCareerStore();
  s.begin();
  s.finish({ targetId: 30 });
  expect(s.targetBonus.value).toBe(0);
  expect(s.completedIds.value).toEqual([1, 3]);
});
it('reports distance change once after upgrades and grants exactly one confirmed bonus per completed flight', () => {
  const s = createCareerStore();
  s.begin();
  s.advance(210);
  expect(s.grantReward('distance')).toBe(false);
  s.finish({ targetId: 1, waveBonus: 17 });
  expect(s.distanceDelta.value).toBeNull();
  expect(s.waveBonus.value).toBe(17);
  expect(s.earned.value).toBe(21 + 15 + 14 + 17);
  expect(s.buy('income')).toBe(true);
  expect(s.grantReward('distance')).toBe(true);
  expect(s.rewardBonus.value).toBe(31);
  expect(s.earned.value).toBe(52 + 15 + 14 + 17);
  expect(s.grantReward('daily')).toBe(false);
  expect(createCareerStore().rewardAvailable.value).toBe(false);
  s.begin();
  s.advance(198);
  s.finish({ waveBonus: -1 });
  expect(s.distanceDelta.value).toBe(-12);
  expect(s.rewardBonus.value).toBe(0);
  expect(s.waveBonus.value).toBe(0);
  expect(s.grantReward('daily')).toBe(false);
  expect(s.grantReward('upgrade', 'structure')).toBe(false);
  expect(s.grantReward('upgrade', 'warhead')).toBe(true);
  expect(s.grantReward('upgrade', 'radius')).toBe(false);
  expect(createCareerStore().career.value.levels.warhead).toBe(1);
  s.begin();
  s.advance(222);
  s.finish({});
  expect(s.distanceDelta.value).toBe(24);
  s.begin();
  s.advance(240);
  s.finish({});
  expect(s.distanceDelta.value).toBeNull();
  expect(s.grantReward('upgrade', 'warhead')).toBe(true);
  s.begin();
  s.advance(340);
  s.finish();
  expect(s.grantReward('upgrade', 'radius')).toBe(false);
});

it('adds one permanent level to each open track plus distance pay without bypassing caps', () => {
  const store = createCareerStore();
  for (const expected of [1, 2, 3, 4, 5, 6, 7, 8]) {
    store.begin();
    store.advance(150);
    store.finish({});
    const cash = store.career.value.cash;
    expect(store.grantReward('upgrade', 'propulsion')).toBe(true);
    const pay = Math.floor(1.5 * (9 + expected));
    expect(store.rewardBonus.value).toBe(pay);
    expect(store.career.value.cash).toBe(cash + pay);
    expect(createCareerStore().career.value.levels).toEqual({
      propulsion: expected,
      fuel: expected,
      controls: expected,
      income: expected,
      structure: 0,
      radius: expected,
      warhead: expected,
    });
  }
  store.begin();
  store.advance(150);
  store.finish({});
  expect(store.grantReward('upgrade', 'propulsion')).toBe(false);
  expect(store.rewardAvailable.peek()).toBe(true);
});
it('keeps migrated levels above the current caps when claiming an upgrade bundle', () => {
  saved = JSON.stringify({ version: 2, levels: { controls: 40, structure: 1 } });
  const store = createCareerStore();
  store.begin();
  store.advance(150);
  store.finish({});
  expect(store.grantReward('upgrade')).toBe(true);
  expect(store.career.value.levels).toMatchObject({ controls: 40, structure: 1, fuel: 1 });
});
it('doubles just the earned daily reward and cannot replay it after reset', () => {
  const s = createCareerStore();
  s.begin();
  s.advance(201);
  s.finish({});
  expect(s.dailyBonus.value).toBe(8);
  expect(s.grantReward('daily')).toBe(true);
  expect(s.earned.value).toBe(36);
  expect(s.rewardBonus.value).toBe(8);
  expect(s.resetProgress()).toBe(true);
  expect(s.rewardAvailable.value).toBe(false);
  expect(s.undoReset()).toBe(true);
  expect(s.grantReward('daily')).toBe(false);
  expect(s.career.value.cash).toBe(36);
});
