/** Field-by-field migration of the active wallet and its undo record. See career.md §2. */
import {
  DEFAULT_CAREER,
  IMPACT_STEPS,
  PRICES,
  TRACKS,
  VEHICLES,
  type Career,
  type Track,
} from '@/config/career';
import {
  buildingKey,
  OUTBUILDINGS,
  readDamage,
  readStrikes,
  type TreeStrike,
  type DamageMap,
} from '@/sim/world/building-damage';
import { civilianPlots, plotBuildings, type Plot } from '@/config/civilian-sites';
import { CITY_BOXES, citySites } from '@/config/city-sites';
import { dressVillage } from '@/config/village-dressing';
import { COURSE_PAD_Z, TARGETS } from '@/config/target-course';
import { HANGAR_ID, MAINTENANCE_ID } from '@/config/airfield';

import { releaseKey } from './release-key';

export const STORAGE_KEY = releaseKey('missile-launcher:career:v1');
export const VERSION = 4;
export const MAP_REVISION = 6;

export function supportsVehicles(version: unknown) {
  return version === 3 || version === VERSION;
}

const LEGACY_LEVELS: Record<Track, readonly number[]> = {
  fuel: [0, 13, 27, 40],
  propulsion: [0, 13, 27, 40],
  controls: [0, 1, 14, 40],
  structure: [0, 2, 2, 2],
  income: [0, 10, 20, 40],
  warhead: [0],
  radius: [0],
};

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
export function whole(value: unknown, limit = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= limit ? value : 0;
}

function readCareer(data: Record<string, unknown>, version: unknown): Career {
  const legacy = version === undefined || version === 1;
  const vehicle = supportsVehicles(version) ? whole(data.vehicle, VEHICLES.length - 1) : 0;
  const saved = fields(data.levels);
  const levels = { ...DEFAULT_CAREER.levels };
  for (const t of TRACKS) {
    if (version !== VERSION && (t === 'warhead' || t === 'radius')) {
      if (version === 3) levels[t] = whole(saved[t], VEHICLES.length) * IMPACT_STEPS;
      continue;
    }
    levels[t] = legacy ? (LEGACY_LEVELS[t][whole(saved[t], 3)] ?? 0) : whole(saved[t], PRICES[t].length);
  }
  const owned =
    version === VERSION &&
    data.nuclearOwned === true &&
    vehicle === VEHICLES.length - 1 &&
    levels.warhead === VEHICLES[vehicle]!.cap;
  return {
    vehicle,
    cash: whole(data.cash),
    best: whole(data.best),
    levels,
    ...(owned ? { nuclearOwned: true } : {}),
  };
}

function readCompleted(ids: unknown, version: unknown, revision: unknown): readonly number[] {
  if (!Array.isArray(ids)) return [];
  const clears = new Set<unknown>(ids);
  const modern = supportsVehicles(version);
  // Credit the inserted hangar only after Northgate or campaign completion.
  // This changes the course list without running the first-clear payout.
  if (
    modern &&
    (revision === undefined || whole(revision, 5) > 0) &&
    (clears.has(30) || (clears.has(HANGAR_ID) && clears.has(24)))
  )
    clears.add(MAINTENANCE_ID);
  return TARGETS.filter((t) => (modern || t.id <= 10) && clears.has(t.id)).map((t) => t.id);
}

export function hasProgress(profile: Career, ids: readonly number[]): boolean {
  return (
    ids.length > 0 ||
    profile.vehicle > 0 ||
    profile.cash > 0 ||
    TRACKS.some((track) => profile.levels[track] > 0)
  );
}

export type Backup = Career & {
  completedIds: readonly number[];
  damage?: DamageMap;
  treeStrikes?: readonly TreeStrike[];
};

// Original 200 km island. Campaign districts are keyed by permanent course ID.
const cityOrigins = new Map([
  [16, [-3300, 43800]],
  [18, [-4800, 37300]],
  [22, [-8500, 26400]],
  [25, [12000, 13800]],
  [27, [13700, 6200]],
] as const);
const civicOrigins = [
  [-1740, 50400],
  [2000, 50700],
  [-1800, 40500],
  [2300, 30000],
  [-2200, 18500],
  [2240, 3200],
] as const;
const plotOrigins = [
  [-400, 51260],
  [780, 50300],
  [-660, 49100],
  [360, 45400],
  [-1510, 43100],
  [790, 40340],
  [-1390, 35000],
  [5110, 36580],
  [1240, 30940],
  [-4620, 33000],
  [-1240, 25700],
  [-8650, 24200],
  [1230, 21240],
  [8100, 21600],
  [-770, 17000],
  [-11770, 15380],
  [900, 12500],
  [11200, 11200],
  [-560, 8100],
  [12980, 4260],
  [1040, 3300],
  [-790, -1600],
  [14380, -2520],
  [730, -6800],
] as const;

// The second map halved all five campaign cities and standalone sites,
// but moved civic districts and rural plots individually.
const previousCivic = [
  [-1450, 24900],
  [1900, 25300],
  [-1100, 20250],
  [1150, 15000],
  [-1100, 9250],
  [1120, 1600],
] as const;
const previousPlots = [
  [-400, 25260],
  [390, 25150],
  [-450, 24150],
  [180, 22700],
  [-305, 22075],
  [570, 19870],
  [-670, 17500],
  [2605, 18265],
  [390, 15700],
  [-2310, 16500],
  [-620, 12900],
  [-4325, 12100],
  [615, 10620],
  [4050, 10800],
  [-325, 8500],
  [-5885, 7690],
  [450, 6225],
  [5600, 5600],
  [-280, 4050],
  [6490, 2130],
  [300, 950],
  [-520, -875],
  [7115, -1260],
  [365, -3400],
] as const;
// Revision 3 used a 20 km course. District order follows cityOrigins then civicOrigins.
const compactCities = [
  [-1300, 16300],
  [-1450, 15100],
  [-2950, 8900],
  [4000, 4650],
  [4600, 2100],
  [-1650, 13900],
  [2350, 15750],
  [1150, 12900],
  [1150, 10150],
  [-1100, 6300],
  [1120, 1150],
] as const;
const compactPlots = [
  [-200, 16920],
  [490, 16670],
  [270, 15700],
  [160, 13900],
  [-615, 14050],
  [350, 12220],
  [-620, 11350],
  [2540, 12120],
  [180, 10700],
  [-1810, 10250],
  [-620, 8810],
  [-3280, 7890],
  [665, 7310],
  [3200, 7150],
  [-285, 5480],
  [-4020, 5040],
  [470, 4250],
  [3880, 3270],
  [-280, 2750],
  [4310, 1110],
  [-1000, 720],
  [-490, -450],
  [4840, -450],
  [515, -2050],
] as const;
type Shift = { x: number; z: number; dx: number; dz: number; width: number; depth: number };
function reaches(hit: TreeStrike, s: Shift) {
  return Math.abs(hit.x - s.x) <= s.width + hit.radius && Math.abs(hit.z - s.z) <= s.depth + hit.radius;
}

function translate<T extends TreeStrike>(hit: T, shift: Shift) {
  return { ...hit, x: hit.x + shift.dx, z: hit.z + shift.dz };
}

function readScars(data: Record<string, unknown>, revision: unknown) {
  const damage = readDamage(data.damage);
  const treeStrikes = readStrikes(data.treeStrikes);
  if (revision === 4) {
    const yard = TARGETS.find((t) => t.id === 4)!;
    const shift = {
      x: 725,
      z: 8250,
      dx: yard.east - 725,
      dz: COURSE_PAD_Z - yard.north - 8250,
      width: yard.size[0] / 2,
      depth: yard.size[2] / 2,
    };
    const moved = new Map(damage);
    const old = moved.get('target:4');
    if (old) moved.set('target:4', translate(old, shift));
    return {
      damage: moved,
      treeStrikes: treeStrikes.map((hit) => (reaches(hit, shift) ? translate(hit, shift) : hit)),
    };
  }
  if (
    (revision !== undefined && revision !== 1 && revision !== 2 && revision !== 3) ||
    (!damage.size && !treeStrikes.length)
  )
    return { damage, treeStrikes };

  const shifts: Shift[] = [];
  const lots = new Map<string, { dest: string; shift: Shift }>();
  const factor = revision === 2 ? 0.5 : 1;
  for (const [id, oldX, oldZ] of revision === 3
    ? ([
        [4, 725, 15400],
        [7, -3800, 5900],
        [30, 0, -2450],
      ] as const)
    : ([
        [4, 1450, 47700],
        [7, -11200, 17400],
        [30, 0, -8000],
      ] as const)) {
    const t = TARGETS.find((t) => t.id === id)!;
    const x = oldX * factor,
      z = oldZ * factor;
    const shift = {
      x,
      z,
      dx: t.east - x,
      dz: COURSE_PAD_Z - t.north - z,
      width: t.size[0] / 2,
      depth: t.size[2] / 2,
    };
    shifts.push(shift);
    const dest = 'target:' + id;
    lots.set(dest, { dest, shift });
  }
  // Only horizontal offsets matter. The terrain is not loaded at career startup.
  const flat = { groundHeightAt: () => 0, seaLevel: 0, halfExtent: 50000, source: 'authored' };
  const targets = TARGETS.map((t) => ({ ...t, x: t.east, z: COURSE_PAD_Z - t.north, y: 0, range: 0 }));
  const origins =
    revision === 3
      ? compactCities
      : [
          ...Array.from(cityOrigins.values(), ([x, z]) => [x * factor, z * factor] as const),
          ...(revision === 2 ? previousCivic : civicOrigins),
        ];
  for (const [i, site] of citySites({ ...flat, targets }).entries()) {
    const [x, z] = origins[i]!;
    const shift = { x, z, dx: site.x - x, dz: site.z - z, width: 448, depth: 400 };
    shifts.push(shift);
    for (const p of site.objects) {
      if (Math.abs(p.x - site.x) <= 448 && (CITY_BOXES[p.model]?.[1] ?? 0) > 6)
        lots.set(buildingKey(p.x - shift.dx, p.z - shift.dz), { dest: buildingKey(p.x, p.z), shift });
    }
  }
  const keys = [...damage.keys()].map((k) => k.split(':').map((n) => Number(n) / 10));
  function buildings(plot: Plot) {
    return [...plotBuildings(plot), ...dressVillage(plot, flat).props.filter((p) => OUTBUILDINGS[p.model])];
  }
  for (const [i, [x, z]] of (revision === 3
    ? compactPlots
    : revision === 2
      ? previousPlots
      : plotOrigins
  ).entries()) {
    const plot = civilianPlots[i]!;
    const shift = { x, z, dx: plot.x - x, dz: plot.z - z, width: 260, depth: 480 };
    shifts.push(shift);
    if (!keys.some(([a, b]) => Math.abs(a! - x) <= 260 && Math.abs(b! - z) <= 480)) continue;
    // Position seeds both house selection and optional sheds.
    const current = new Map(buildings(plot).map((p) => [buildingKey(p.x, p.z), p.model]));
    for (const p of buildings({ ...plot, x, z })) {
      const dest = buildingKey(p.x + shift.dx, p.z + shift.dz);
      if (current.get(dest) === p.model) lots.set(buildingKey(p.x, p.z), { dest, shift });
    }
  }
  const moved = new Map(damage);
  for (const [key, hit] of damage) {
    const lot = lots.get(key);
    if (!lot) continue;
    const { dest, shift } = lot;
    if (dest !== key && moved.has(dest)) continue;
    if (!reaches(hit, shift)) continue;
    moved.delete(key);
    moved.set(dest, translate(hit, shift));
  }
  const strikes = treeStrikes.map((hit) => {
    const shift = shifts.find((s) => reaches(hit, s));
    return shift ? translate(hit, shift) : hit;
  });
  return { damage: moved, treeStrikes: strikes };
}

export function readCampaign(value: unknown) {
  const data = fields(value);
  const career = readCareer(data, data.version);
  const { damage, treeStrikes } = readScars(data, data.mapRevision);
  const completedIds = readCompleted(data.completedIds, data.version, data.mapRevision);
  let backup: Backup | undefined;
  if (data.beforeReset) {
    const raw = fields(data.beforeReset);
    // Older resets kept clears outside the backup.
    const oldFormat = raw.completedIds === undefined;
    const saved = readCareer(raw, data.version);
    const ids = readCompleted(raw.completedIds, data.version, data.mapRevision);
    const { damage: savedDamage, treeStrikes: savedTrees } = readScars(raw, data.mapRevision);
    if (
      !treeStrikes.length &&
      !damage.size &&
      !hasProgress(career, oldFormat ? [] : completedIds) &&
      (savedTrees.length || savedDamage.size || hasProgress(saved, ids))
    ) {
      backup = {
        ...saved,
        damage: savedDamage,
        treeStrikes: savedTrees,
        best: career.best,
        completedIds: oldFormat ? completedIds : ids,
      };
    }
  }
  return { career, completedIds, damage, treeStrikes, backup };
}
