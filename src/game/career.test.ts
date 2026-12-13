import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CAREER,
  MAX_GAME_LOAD,
  PRICES,
  hasMachShield,
  payout,
  nextCost,
  rate,
  structureLimit,
  TRACKS,
  upgradeProgress,
} from '@/config/career';
import { createCareerStore } from './career';

const key = 'missile-launcher:career:v1';
const values = new Map<string, string>();
const storage = {
  getItem: vi.fn((name: string) => values.get(name) ?? null),
  setItem: vi.fn((name: string, value: string) => {
    values.set(name, value);
  }),
};

beforeEach(() => {
  values.clear();
  vi.clearAllMocks();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

function run(store: ReturnType<typeof createCareerStore>, metres: number) {
  store.begin();
  store.advance(metres);
  store.finish();
}

describe('career completion bonuses', () => {
  afterEach(() => vi.useRealTimers());
  // Day 1 of the rotation has 200 m total, a 100 m flight and a target.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1970, 0, 2, 12));
  });

  it('pays all sources once, saves once and clears the result on retry', () => {
    const store = createCareerStore();
    store.begin();
    store.advance(200);
    store.finish({ targetId: 1 });
    store.finish({ targetId: 1 });
    expect(store.earned.value).toBe(214);
    expect(store.targetBonus.value).toBe(180);
    expect(store.dailyBonus.value).toBe(14);
    expect(store.career.value.cash).toBe(214);
    expect(storage.setItem).toHaveBeenCalledOnce();
    const next = createCareerStore();
    next.begin();
    next.advance(100);
    next.finish({ targetId: 1 });
    expect(next.dailyBonus.value).toBe(0);
    expect(next.targetBonus.value).toBe(0);
    expect(next.career.value.cash).toBe(224);
    expect(next.completedIds.value).toEqual([1]);
    next.begin();
    expect([next.earned.value, next.targetBonus.value, next.dailyBonus.value]).toEqual([0, 0, 0]);
  });

  it('clears targets on reset and restores them on undo while keeping paid daily goals', () => {
    const store = createCareerStore();
    store.begin();
    store.advance(250);
    store.finish({ targetId: 1 });
    const completed = store.daily.value;
    expect(store.resetProgress()).toBe(true);
    expect(store.dailyBonus.value).toBe(0);
    expect(store.targetBonus.value).toBe(0);
    vi.setSystemTime(new Date(1970, 0, 1));
    const restored = createCareerStore();
    expect(restored.completedIds.value).toEqual([]);
    expect(restored.undoReset()).toBe(true);
    expect(restored.completedIds.value).toEqual([1]);
    expect(restored.daily.value).toEqual(completed);
    restored.begin();
    restored.advance(250);
    restored.finish({});
    expect(restored.dailyBonus.value).toBe(0);
    vi.setSystemTime(new Date(1970, 0, 2));
    restored.refreshDaily();
    expect(restored.daily.value).toEqual(completed);
    vi.setSystemTime(new Date(1970, 0, 3));
    restored.refreshDaily();
    expect(restored.daily.value.goals.every((g) => g.progress === 0)).toBe(true);
  });

  it('pays the tank once in the new career without repeating daily rewards or retaining undo', () => {
    const store = createCareerStore();
    store.begin();
    store.advance(250);
    store.finish({ targetId: 1 });
    expect(store.resetProgress()).toBe(true);
    expect(store.completedIds.value).toEqual([]);
    expect(store.career.value).toEqual({ ...DEFAULT_CAREER, best: 250 });
    const fresh = createCareerStore();
    fresh.begin();
    fresh.finish({ targetId: 1 });
    expect(fresh.undoReset()).toBe(false);
    expect(fresh.targetBonus.value).toBe(180);
    expect(fresh.dailyBonus.value).toBe(0);
    fresh.begin();
    fresh.finish({ targetId: 1 });
    expect(fresh.targetBonus.value).toBe(0);
    expect(createCareerStore().career.value.cash).toBe(180);
  });

  it('supports old backups and saves with only cleared targets', () => {
    values.set(key, JSON.stringify({ version: 2, completedIds: [1], beforeReset: 'invalid' }));
    expect(createCareerStore().canUndoReset.value).toBe(false);
    values.set(key, JSON.stringify({ version: 2, completedIds: [1, 3], beforeReset: { cash: 80 } }));
    const old = createCareerStore();
    expect(old.undoReset()).toBe(true);
    expect(old.completedIds.value).toEqual([1, 3]);
    expect(old.career.value.cash).toBe(80);
    values.set(key, JSON.stringify({ version: 2, completedIds: [1, 1, 20, '2'] }));
    expect(createCareerStore().resetProgress()).toBe(true);
    const reset = createCareerStore();
    expect(reset.completedIds.value).toEqual([]);
    expect(reset.undoReset()).toBe(true);
    expect(createCareerStore().completedIds.value).toEqual([1]);
  });

  it('validates cleared IDs inside a reset backup before restoring', () => {
    const beforeReset = { cash: 220, completedIds: [2, 1, 1, '4', 99, null] };
    values.set(key, JSON.stringify({ version: 2, beforeReset }));
    const store = createCareerStore();
    expect(store.undoReset()).toBe(true);
    expect(store.completedIds.value).toEqual([1, 2]);
  });

  it('keeps abandoned flights out of daily totals and assigns cross-midnight runs at completion', () => {
    const store = createCareerStore();
    run(store, 500);
    expect(store.daily.value.goals.every((g) => g.progress === 0)).toBe(true);
    store.begin();
    store.advance(100);
    vi.setSystemTime(new Date(1970, 0, 3));
    store.finish({});
    expect(store.daily.value.day).toBe(2);
    expect(store.daily.value.goals.map((g) => g.progress)).toEqual([1, 1, 100]);
    expect(store.dailyBonus.value).toBe(4);
    expect(store.career.value.cash).toBe(64);
  });

  it('retains the latest date after buying before the first flight of a new day', () => {
    const first = createCareerStore();
    first.begin();
    first.advance(250);
    first.finish({ targetId: 1 });
    expect(first.dailyBonus.value).toBe(14);
    vi.setSystemTime(new Date(1970, 0, 3));
    const morning = createCareerStore();
    expect(morning.buy('fuel')).toBe(true);
    vi.setSystemTime(new Date(1970, 0, 2));
    const rolledBack = createCareerStore();
    expect(rolledBack.daily.value.day).toBe(2);
    expect(rolledBack.daily.value.goals.every((g) => g.progress === 0)).toBe(true);
  });

  it('accepts only distinct known course IDs in an existing v2 career', () => {
    values.set(key, JSON.stringify({ version: 2, cash: 130, completedIds: [2, 1, 2, -4, '3', 0, 11] }));
    const store = createCareerStore();
    expect(store.completedIds.value).toEqual([1, 2]);
    expect(store.career.value.cash).toBe(130);
  });

  it('keeps the last hit paid and future daily boards achievable after clearing the course', () => {
    const store = createCareerStore();
    let total = 0;
    for (let id = 1; id <= 10; id++) {
      store.begin();
      store.finish({ targetId: id });
      total += store.targetBonus.value;
    }
    expect(total).toBe(578_130);
    expect(store.career.value.cash).toBe(total + 6);
    expect(createCareerStore().daily.value.goals[2]).toMatchObject({ kind: 'target', progress: 1 });
    vi.setSystemTime(new Date(1970, 0, 4));
    store.refreshDaily();
    expect(store.daily.value.goals[2]).toMatchObject({ kind: 'flights', goal: 3, reward: 6 });
    store.begin();
    store.advance(1);
    store.finish({});
    expect(createCareerStore().daily.value.goals[2]).toMatchObject({ kind: 'flights', progress: 1 });
    expect(store.resetProgress()).toBe(true);
    const reset = createCareerStore();
    expect(reset.daily.value).toEqual(store.daily.value);
    vi.setSystemTime(new Date(1970, 0, 7));
    reset.refreshDaily();
    expect(reset.daily.value.goals[2]?.kind).toBe('target');
    expect(reset.undoReset()).toBe(true);
    expect(reset.daily.value.goals[2]?.kind).toBe('flights');
    expect(createCareerStore().daily.value).toEqual(reset.daily.value);
  });

  it('ignores unsafe awards without discarding legitimate earnings', () => {
    const store = createCareerStore();
    for (const targetId of [-1, 1.25, Number.MAX_SAFE_INTEGER, Infinity, NaN]) {
      store.begin();
      store.advance(20);
      store.finish({ targetId });
      expect(store.earned.value).toBe(2);
      expect(store.targetBonus.value).toBe(0);
      expect(store.dailyBonus.value).toBe(0);
    }
  });
});

describe('career', () => {
  it('banks money across runs and spends exactly the listed amounts', () => {
    const s = createCareerStore();
    expect(s.career.value).toEqual(DEFAULT_CAREER);
    for (const m of [30, 40, 30]) run(s, m);
    expect(s.career.value.cash).toBe(10);
    expect(s.career.value.best).toBe(40);
    expect(s.buy('fuel')).toBe(true);
    expect(s.career.value.cash).toBe(0);
    const reloaded = createCareerStore();
    expect(reloaded.career.value.levels.fuel).toBe(1);
    for (const m of [90, 120]) run(reloaded, m);
    expect(reloaded.career.value.cash).toBe(21);
    expect(reloaded.buy('controls')).toBe(true);
    expect(createCareerStore().career.value).toEqual({
      cash: 1,
      best: 120,
      levels: { fuel: 1, controls: 1, propulsion: 0, structure: 0, income: 0 },
    });
  });
  it('counts only newly reached whole metres and saves once on finish', () => {
    const s = createCareerStore();
    s.advance(999);
    s.begin();
    for (const m of [0.9, 98.3, 40, 98.9, 100.3, 100, NaN, Infinity, Number.MAX_VALUE, -1]) s.advance(m);
    expect(s.distance.value).toBe(100);
    expect(s.earned.value).toBe(10);
    expect(s.career.value.cash).toBe(10);
    expect(s.buy('fuel')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
    s.finish();
    s.advance(200);
    s.finish();
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(s.career.value.cash).toBe(10);
    expect(s.earned.value).toBe(10);
    s.begin();
    expect(s.earned.value).toBe(0);
    expect(s.distance.value).toBe(0);
    expect(s.career.value.best).toBe(100);
  });
  it('pays for accumulated metres without rounding every tick or leaking cents to the next run', () => {
    const s = createCareerStore();
    s.begin();
    for (let m = 1; m <= 109; m++) s.advance(m);
    expect(s.career.value).toMatchObject({ best: 109, cash: 10 });
    expect(s.earned.value).toBe(10);
    s.finish();
    run(s, 9);
    expect(s.earned.value).toBe(0);
    expect(s.career.value.cash).toBe(10);
    expect(payout(109.9, DEFAULT_CAREER)).toBe(10);
    expect(payout(100, { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, income: 19 } })).toBe(29);
    for (const n of [-1, Infinity, NaN, Number.MAX_VALUE]) expect(payout(n, DEFAULT_CAREER)).toBe(0);
  });
  it('enforces all 162 prices, caps and the new rate on subsequent runs', () => {
    const s = createCareerStore();
    expect(s.buy('income')).toBe(false);
    expect(rate(s.career.value)).toBe(0.1);
    run(s, 7_080_640);
    const first = { fuel: 10, propulsion: 15, controls: 20, structure: 600, income: 25 };
    for (const track of TRACKS) {
      const count = track === 'structure' ? 2 : 40;
      expect(PRICES[track]).toHaveLength(count);
      for (let index = 0; index < count; index++) {
        const cost = track === 'structure' ? [600, 25_000][index]! : Math.round(first[track] * 1.21 ** index);
        const before = s.career.value.cash;
        expect(nextCost(s.career.value, track)).toBe(cost);
        expect(s.buy(track)).toBe(true);
        expect(s.career.value.cash).toBe(before - cost);
        if (track === 'income') {
          run(s, 100);
          expect(s.earned.value).toBe(11 + index);
          expect(rate(s.career.value)).toBe((11 + index) / 100);
        }
      }
      expect(nextCost(s.career.value, track)).toBeNull();
      expect(s.buy(track)).toBe(false);
    }
    expect(s.career.value.cash).toBe(1220);
    expect(createCareerStore().career.value).toEqual(s.career.value);
  });
  it('reports the cheapest level and counts affordable choices without spending cash', () => {
    const s = createCareerStore();
    const progress = () => upgradeProgress(s.career.value);
    run(s, 71);
    expect(progress()).toEqual({ remaining: 162, ready: 0, next: 'fuel', shortfall: 3 });
    run(s, 30);
    expect(progress()).toEqual({ remaining: 162, ready: 1, next: 'fuel', shortfall: 0 });
    run(s, 100);
    expect(progress()).toEqual({ remaining: 162, ready: 3, next: 'fuel', shortfall: 0 });
    expect(s.career.value.cash).toBe(20);
    expect(s.buy('fuel')).toBe(true);
    expect(progress()).toEqual({ remaining: 161, ready: 0, next: 'fuel', shortfall: 2 });
  });
  it('skips completed tracks and reports full ownership after the last purchase', () => {
    const levels = { fuel: 40, propulsion: 40, controls: 39, structure: 2, income: 40 };
    values.set(key, JSON.stringify({ version: 2, levels, cash: 33_857 }));
    const s = createCareerStore();
    expect(upgradeProgress(s.career.value)).toEqual({
      remaining: 1,
      ready: 0,
      next: 'controls',
      shortfall: 1,
    });
    expect(s.buy('controls')).toBe(false);
    run(s, 2);
    expect(s.buy('controls')).toBe(true);
    expect(upgradeProgress(s.career.value)).toEqual({ remaining: 0, ready: 0, next: null, shortfall: 0 });
  });
  it.each([
    { strategy: 'cheapest', first: 2, last: 151 },
    { strategy: 'income first', first: 4, last: 147 },
  ])('spaces purchases across the scripted career for $strategy', ({ strategy, first, last }) => {
    const s = createCareerStore();
    const purchases: number[] = [];
    for (let attempt = 1; attempt <= last && purchases.length < 162; attempt++) {
      run(s, Math.min(40_000, Math.round(75 * 1.05 ** (attempt - 1))));
      while (purchases.length < 162) {
        const profile = s.career.value;
        const saveForIncome = strategy === 'income first' && nextCost(profile, 'income') !== null;
        const choice = saveForIncome ? 'income' : upgradeProgress(profile).next;
        if (!choice || !s.buy(choice)) break;
        purchases.push(attempt);
      }
    }
    expect(purchases).toHaveLength(162);
    expect(purchases[0]).toBe(first);
    expect(purchases.at(-1)).toBe(last);
    expect(upgradeProgress(s.career.value).remaining).toBe(0);
  });
  it('requires the Mach shield before raising the turn limit', () => {
    expect(TRACKS).toEqual(['fuel', 'propulsion', 'controls', 'structure', 'income']);
    expect(MAX_GAME_LOAD).toBe(9);
    const levels = [0, 1, 2, 3, -1, 4, 1.5, NaN];
    expect(levels.map(structureLimit)).toEqual([7, 7, MAX_GAME_LOAD, 7, 7, 7, 7, 7]);
    expect(levels.filter(hasMachShield)).toEqual([1, 2]);
  });
  it('adds Structure to a four-track save and preserves the new first level on reload', () => {
    const old = { fuel: 1, propulsion: 2, controls: 1, income: 3 };
    const levels = { fuel: 13, propulsion: 27, controls: 1, income: 40, structure: 0 };
    values.set(key, JSON.stringify({ cash: 599, best: 88, levels: old }));
    const s = createCareerStore();
    expect(s.career.value).toEqual({ cash: 599, best: 88, levels });
    expect(s.buy('structure')).toBe(false);
    run(s, 2);
    expect(s.buy('structure')).toBe(true);
    const reloaded = createCareerStore();
    expect(reloaded.career.value).toEqual({ cash: 0, best: 88, levels: { ...levels, structure: 1 } });
    expect(reloaded.buy('structure')).toBe(false);
    run(reloaded, 50_000);
    expect(reloaded.buy('structure')).toBe(true);
    expect(createCareerStore().career.value.levels.structure).toBe(2);
  });
  it('keeps valid v2 levels intact and discards invalid levels in both saved records', () => {
    const levels = { fuel: 41, propulsion: 3, structure: 3, income: -1, controls: 14 };
    values.set(key, JSON.stringify({ version: 2, best: 91, beforeReset: { levels } }));
    const s = createCareerStore();
    expect(s.undoReset()).toBe(true);
    expect(createCareerStore().career.value).toEqual({
      cash: 0,
      best: 91,
      levels: { fuel: 0, propulsion: 3, structure: 0, income: 0, controls: 14 },
    });
  });
  it.each([1, 2, 3])(
    'preserves old Structure level %i as a completed purchase, including undo',
    (structure) => {
      const levels = { fuel: 1, propulsion: 2, controls: 3, structure, income: 1 };
      const old = { cash: 22_000, best: 88, levels };
      const expected = {
        ...old,
        levels: { fuel: 13, propulsion: 27, controls: 40, structure: 2, income: 10 },
      };
      values.set(key, JSON.stringify(old));
      const s = createCareerStore();
      expect(s.career.value).toEqual(expected);
      expect(nextCost(s.career.value, 'structure')).toBeNull();
      expect(s.buy('structure')).toBe(false);
      expect(s.career.value).toEqual(expected);
      values.set(key, JSON.stringify({ best: old.best, beforeReset: old }));
      const pending = createCareerStore();
      expect(pending.undoReset()).toBe(true);
      expect(pending.career.value).toEqual(expected);
      expect(JSON.parse(values.get(key)!)).toEqual({ ...expected, version: 2 });
    },
  );
  it('does not grant Structure for corrupt legacy levels', () => {
    for (const structure of ['1', -1, 0.5, 4, true, null, {}]) {
      values.set(key, JSON.stringify({ levels: { structure } }));
      expect(createCareerStore().career.value.levels.structure).toBe(0);
    }
  });
  it('repairs malformed or partial saves without overwriting unrelated keys', () => {
    values.set(key, '{');
    expect(createCareerStore().career.value).toEqual(DEFAULT_CAREER);
    values.set('other', 'untouched');
    values.set(
      key,
      JSON.stringify({
        cash: -1,
        best: 81,
        levels: { fuel: 3, propulsion: 4, controls: '1', income: 1.5 },
        junk: 1,
      }),
    );
    const s = createCareerStore();
    expect(s.career.value).toEqual({ cash: 0, best: 81, levels: { ...DEFAULT_CAREER.levels, fuel: 40 } });
    run(s, 12);
    expect(values.get('other')).toBe('untouched');
    expect(s.persistent.value).toBe(true);
  });
  it('retains purchases and earnings in memory if storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw Error('denied');
      },
      setItem() {
        throw Error('denied');
      },
    });
    const s = createCareerStore();
    expect(s.persistent.value).toBe(false);
    run(s, 145);
    expect(s.buy('fuel')).toBe(true);
    expect(s.career.value.cash).toBe(4);
    expect(s.persistent.value).toBe(false);
  });
});
