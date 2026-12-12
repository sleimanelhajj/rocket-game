import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CAREER,
  MAX_GAME_LOAD,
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

describe('career', () => {
  it('banks money across runs and spends exactly the listed amounts', () => {
    const s = createCareerStore();
    expect(s.career.value).toEqual(DEFAULT_CAREER);
    for (const m of [30, 40, 30]) run(s, m);
    expect(s.career.value.cash).toBe(100);
    expect(s.career.value.best).toBe(40);
    expect(s.buy('fuel')).toBe(true);
    expect(s.career.value.cash).toBe(0);
    const reloaded = createCareerStore();
    expect(reloaded.career.value.levels.fuel).toBe(1);
    for (const m of [90, 120]) run(reloaded, m);
    expect(reloaded.career.value.cash).toBe(210);
    expect(reloaded.buy('controls')).toBe(true);
    expect(createCareerStore().career.value).toEqual({
      cash: 10,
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
    expect(s.earned.value).toBe(100);
    expect(s.career.value.cash).toBe(100);
    expect(s.buy('fuel')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
    s.finish();
    s.advance(200);
    s.finish();
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(s.career.value.cash).toBe(100);
    expect(s.earned.value).toBe(100);
    s.begin();
    expect(s.earned.value).toBe(0);
    expect(s.distance.value).toBe(0);
    expect(s.career.value.best).toBe(100);
  });
  it('enforces each price, track cap and the new rate on subsequent runs', () => {
    const s = createCareerStore();
    expect(s.buy('income')).toBe(false);
    expect(rate(s.career.value)).toBe(1);
    run(s, 51_125);
    const costs = {
      fuel: [100, 1200, 6600],
      propulsion: [150, 1700, 9000],
      controls: [200, 1500, 8000],
      structure: [12_275],
      income: [400, 3000, 7000],
    };
    for (const track of TRACKS) {
      for (const [index, cost] of costs[track].entries()) {
        const before = s.career.value.cash;
        expect(nextCost(s.career.value, track)).toBe(cost);
        expect(s.buy(track)).toBe(true);
        expect(s.career.value.cash).toBe(before - cost);
        if (track === 'income') {
          run(s, 10);
          expect(s.earned.value).toBe([20, 30, 50][index]);
        }
      }
      expect(nextCost(s.career.value, track)).toBeNull();
      expect(s.buy(track)).toBe(false);
    }
    expect(s.career.value.cash).toBe(20 + 30 + 50);
  });
  it('reports the cheapest level and counts affordable choices without spending cash', () => {
    const s = createCareerStore();
    const progress = () => upgradeProgress(s.career.value);
    run(s, 71);
    expect(progress()).toEqual({ remaining: 13, ready: 0, next: 'fuel', shortfall: 29 });
    run(s, 29);
    expect(progress()).toEqual({ remaining: 13, ready: 1, next: 'fuel', shortfall: 0 });
    run(s, 100);
    expect(progress()).toEqual({ remaining: 13, ready: 3, next: 'fuel', shortfall: 0 });
    expect(s.career.value.cash).toBe(200);
    expect(s.buy('fuel')).toBe(true);
    expect(progress()).toEqual({ remaining: 12, ready: 0, next: 'propulsion', shortfall: 50 });
  });
  it('skips completed tracks and reports full ownership after the last purchase', () => {
    const levels = { fuel: 3, propulsion: 3, controls: 2, structure: 1, income: 3 };
    values.set(key, JSON.stringify({ levels, cash: 7999 }));
    const s = createCareerStore();
    expect(upgradeProgress(s.career.value)).toEqual({
      remaining: 1,
      ready: 0,
      next: 'controls',
      shortfall: 1,
    });
    expect(s.buy('controls')).toBe(false);
    run(s, 1);
    expect(s.buy('controls')).toBe(true);
    expect(upgradeProgress(s.career.value)).toEqual({ remaining: 0, ready: 0, next: null, shortfall: 0 });
  });
  it.each([
    { strategy: 'cheapest', first: 2, last: 40 },
    { strategy: 'income first', first: 5, last: 35 },
  ])('spaces purchases across the scripted career for $strategy', ({ strategy, first, last }) => {
    const s = createCareerStore();
    const purchases: number[] = [];
    for (let attempt = 1; attempt <= last && purchases.length < 13; attempt++) {
      run(s, attempt <= 3 ? 75 : attempt <= 8 ? 150 : attempt <= 15 ? 300 : 500);
      while (purchases.length < 13) {
        const profile = s.career.value;
        const saveForIncome = strategy === 'income first' && nextCost(profile, 'income') !== null;
        const choice = saveForIncome ? 'income' : upgradeProgress(profile).next;
        if (!choice || !s.buy(choice)) break;
        purchases.push(attempt);
      }
    }
    expect(purchases).toHaveLength(13);
    expect(purchases[0]).toBe(first);
    expect(purchases.at(-1)).toBe(last);
    expect(upgradeProgress(s.career.value).remaining).toBe(0);
  });
  it('offers just the starter and maximum arcade limits', () => {
    expect(TRACKS).toEqual(['fuel', 'propulsion', 'controls', 'structure', 'income']);
    expect(MAX_GAME_LOAD).toBe(9);
    expect([0, 1, 2, 3, -1, 4, 1.5, NaN].map(structureLimit)).toEqual([7, MAX_GAME_LOAD, 7, 7, 7, 7, 7, 7]);
  });
  it('adds Structure to a four-track save, then persists the purchase', () => {
    const levels = { fuel: 1, propulsion: 2, controls: 1, income: 3 };
    values.set(key, JSON.stringify({ cash: 12_270, best: 88, levels }));
    const s = createCareerStore();
    expect(s.career.value).toEqual({ cash: 12_270, best: 88, levels: { ...levels, structure: 0 } });
    expect(s.buy('structure')).toBe(false);
    run(s, 1);
    expect(s.buy('structure')).toBe(true);
    expect(createCareerStore().career.value).toEqual({
      cash: 0,
      best: 88,
      levels: { ...levels, structure: 1 },
    });
  });
  it.each([1, 2, 3])(
    'preserves old Structure level %i as a completed purchase, including undo',
    (structure) => {
      const levels = { fuel: 1, propulsion: 2, controls: 3, structure, income: 1 };
      const old = { cash: 22_000, best: 88, levels };
      const expected = { ...old, levels: { ...levels, structure: 1 } };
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
      expect(JSON.parse(values.get(key)!)).toEqual(expected);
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
    expect(s.career.value).toEqual({ cash: 0, best: 81, levels: { ...DEFAULT_CAREER.levels, fuel: 3 } });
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
    expect(s.career.value.cash).toBe(45);
    expect(s.persistent.value).toBe(false);
  });
});
