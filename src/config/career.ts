/** Distance economy. Spec: docs/specs/career.md §3. */
export const TRACKS = ['fuel', 'propulsion', 'controls', 'structure', 'income'] as const;
export type Track = (typeof TRACKS)[number];

export interface Career {
  readonly cash: number;
  readonly best: number;
  readonly levels: Readonly<Record<Track, number>>;
}

export const DEFAULT_CAREER: Career = Object.freeze({
  cash: 0,
  best: 0,
  levels: Object.freeze({ fuel: 0, propulsion: 0, controls: 0, structure: 0, income: 0 }),
});

export const PRICES: Readonly<Record<Track, readonly number[]>> = {
  fuel: [100, 1200, 6600],
  propulsion: [150, 1700, 9000],
  controls: [200, 1500, 8000],
  structure: [12_275],
  income: [400, 3000, 7000],
};
const RATES = [1, 2, 3, 5] as const;
export const MAX_GAME_LOAD = 9;

export function structureLimit(level: number): number {
  return level === 1 ? MAX_GAME_LOAD : 7;
}

export function nextCost(c: Career, t: Track): number | null {
  return PRICES[t][c.levels[t]] ?? null;
}

/** Count affordable choices independently, even when the balance covers only one purchase. */
export function upgradeProgress(profile: Career) {
  let ready = 0;
  let remaining = 0;
  let next: Track | null = null;
  let cheapest = Infinity;
  for (const track of TRACKS) {
    const cost = nextCost(profile, track);
    if (cost === null) continue;
    remaining += PRICES[track].length - profile.levels[track];
    if (cost <= profile.cash) ready++;
    if (cost < cheapest) {
      next = track;
      cheapest = cost;
    }
  }
  const shortfall = next === null ? 0 : Math.max(0, cheapest - profile.cash);
  return { ready, remaining, next, shortfall };
}

export function rate(c: Career): number {
  return RATES[c.levels.income] ?? RATES[0];
}
