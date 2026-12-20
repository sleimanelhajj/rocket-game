/** Distance economy. Spec: docs/specs/career.md §3. */
import { MAX_LEVEL } from './progression';
import { isPortalBuild } from './distribution';

export const TRACKS = ['fuel', 'propulsion', 'controls', 'structure', 'income', 'warhead', 'radius'] as const;
export type Track = (typeof TRACKS)[number];

export const NUCLEAR_PRICE = 5000;

export interface Career {
  readonly drone?: boolean;
  readonly nuclearOwned?: boolean;
  readonly vehicle: number;
  readonly cash: number;
  readonly best: number;
  readonly levels: Readonly<Record<Track, number>>;
}

export const DEFAULT_CAREER: Career = Object.freeze({
  vehicle: 0,
  cash: 0,
  best: 0,
  levels: Object.freeze({
    fuel: 0,
    propulsion: 0,
    controls: 0,
    structure: 0,
    income: 0,
    warhead: 0,
    radius: 0,
  }),
});

export const VEHICLES = [
  { name: '122mm', price: 0, cap: 8, structure: 0 },
  { name: isPortalBuild() ? 'BGM-109' : 'Tomahawk', price: 100, cap: 16, structure: 0 },
  { name: 'Khorramshahr', price: 500, cap: 24, structure: 1 },
  { name: 'Sejjil', price: 3000, cap: 32, structure: 1 },
  { name: 'Sarmat', price: 6500, cap: 40, structure: 2 },
] as const;

/** Chapter 2 shares the original economy. See docs/specs/drone-catalog.md. */
const halfPrice = VEHICLES[4].price / 2;
export const DRONES = [
  { ...VEHICLES[0], name: 'FPV quad' },
  { ...VEHICLES[1], name: 'Shahed-136' },
  { ...VEHICLES[2], name: 'MQ-9 Reaper' },
  { ...VEHICLES[3], name: 'Kızılelma' },
  { ...VEHICLES[4], name: 'X-47B', price: halfPrice, cap: 36 },
  { ...VEHICLES[4], name: 'S-70 Okhotnik', price: halfPrice },
] as const;

export function vehiclesFor(profile: Pick<Career, 'drone'>) {
  return profile.drone ? DRONES : VEHICLES;
}

export const IMPACT_STEPS = 8;
const IMPACT_PRICES = [120, 360, 800, 6400, 8000].flatMap((budget) => {
  const base = Math.floor(budget / IMPACT_STEPS);
  const remainder = budget % IMPACT_STEPS;
  return Array.from({ length: IMPACT_STEPS }, (_, i) => (i < IMPACT_STEPS - remainder ? base : base + 1));
});
const RADII = [0, 12, 30, 65, 125, 240] as const;

function validImpactLevel(level: number) {
  return Number.isInteger(level) && level >= 0 && level <= IMPACT_PRICES.length;
}

export function impactPower(level: number) {
  return validImpactLevel(level) ? (MAX_LEVEL + level) / MAX_LEVEL : 1;
}
export function impactRadius(level: number) {
  if (!validImpactLevel(level)) return 0;
  const tier = Math.floor(level / IMPACT_STEPS);
  const start = RADII[tier]!;
  const end = RADII[tier + 1] ?? start;
  return start + ((end - start) * (level % IMPACT_STEPS)) / IMPACT_STEPS;
}
export function trackCap(profile: Career, track: Track) {
  const fleet = vehiclesFor(profile);
  const vehicle = fleet[profile.vehicle] ?? fleet[0];
  if (track === 'structure') return vehicle.structure;
  return vehicle.cap;
}
export function nextVehicle(profile: Career) {
  return vehiclesFor(profile)[profile.vehicle + 1] ?? null;
}
export function canBuyVehicle(profile: Career) {
  const next = nextVehicle(profile);
  return (
    next !== null &&
    profile.cash >= next.price &&
    TRACKS.every((t) => profile.levels[t] >= trackCap(profile, t))
  );
}

// Match each eight-level band to the distance earnings of its vehicle.
const prices = (starter: number, base: number) =>
  Array.from({ length: MAX_LEVEL }, (_, level) => {
    const tier = Math.floor(level / VEHICLES[0].cap);
    if (!tier) return starter;
    const multiplier = [3, 6, 16, 40][tier - 1]!;
    return Math.round(base * multiplier * 1.05 ** (level % VEHICLES[0].cap));
  });

export const PRICES: Readonly<Record<Track, readonly number[]>> = {
  fuel: prices(10, 10),
  propulsion: prices(11, 15),
  controls: prices(14, 20),
  structure: [600, 3000],
  income: prices(12, 25),
  warhead: IMPACT_PRICES,
  radius: IMPACT_PRICES,
};
export const MAX_GAME_LOAD = 9;

export function hasMachShield(level: number): boolean {
  return level === 1 || level === 2;
}

export function structureLimit(level: number): number {
  return level === 2 ? MAX_GAME_LOAD : 7;
}

export function nextCost(c: Career, t: Track): number | null {
  if (c.levels[t] >= trackCap(c, t)) return null;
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
    remaining += trackCap(profile, track) - profile.levels[track];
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
