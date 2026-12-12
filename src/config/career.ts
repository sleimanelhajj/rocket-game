/** Distance economy. Spec: docs/specs/career.md §3. */
import { MAX_LEVEL } from './progression';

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

const prices = (first: number) =>
  Array.from({ length: MAX_LEVEL }, (_, level) => Math.round(first * 1.21 ** level));

export const PRICES: Readonly<Record<Track, readonly number[]>> = {
  fuel: prices(10),
  propulsion: prices(15),
  controls: prices(20),
  structure: [600, 25_000],
  income: prices(25),
};
/** Temporary equipment. Never store these levels in place of the player's purchases. */
export const PRACTICE_LEVELS: Career['levels'] = Object.freeze({
  fuel: PRICES.fuel.length,
  propulsion: PRICES.propulsion.length,
  controls: PRICES.controls.length,
  structure: PRICES.structure.length,
  income: PRICES.income.length,
});
export const MAX_GAME_LOAD = 9;

export function hasMachShield(level: number): boolean {
  return level === 1 || level === 2;
}

export function structureLimit(level: number): number {
  return level === 2 ? MAX_GAME_LOAD : 7;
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

function centsPerMetre({ levels: { income } }: Career) {
  return 10 + (Number.isInteger(income) && income >= 0 && income <= MAX_LEVEL ? income : 0);
}

export function rate(c: Career): number {
  return centsPerMetre(c) / 100;
}

/** Round the run total once, independent of the number of distance updates. */
export function payout(metres: number, c: Career): number {
  const whole = Math.floor(metres);
  if (!Number.isSafeInteger(whole) || whole <= 0) return 0;
  const cents = centsPerMetre(c);
  // Split off hundreds before multiplying to keep even very large distances safe.
  return Math.floor(whole / 100) * cents + Math.floor(((whole % 100) * cents) / 100);
}
