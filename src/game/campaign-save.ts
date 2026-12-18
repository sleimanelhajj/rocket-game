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
import { TARGETS } from '@/config/target-course';

import { releaseKey } from './release-key';

export const STORAGE_KEY = releaseKey('missile-launcher:career:v1');
export const VERSION = 4;
export const MAP_REVISION = 2;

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
  return { vehicle, cash: whole(data.cash), best: whole(data.best), levels };
}

function readCompleted(ids: unknown, version: unknown): readonly number[] {
  return Array.isArray(ids)
    ? TARGETS.filter((t) => (supportsVehicles(version) || t.id <= 10) && ids.includes(t.id)).map((t) => t.id)
    : [];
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
  if ((revision !== undefined && revision !== 1) || (!damage.size && !treeStrikes.length))
    return { damage, treeStrikes };

  const shifts: Shift[] = [];
  const lots = new Map<string, { dest: string; shift: Shift }>();
  for (const [id, x, z] of [
    [4, 1450, 47700],
    [7, -11200, 17400],
    [25, 12000, 13800],
    [30, 0, -8000],
  ] as const) {
    const t = TARGETS.find((t) => t.id === id)!;
    const shift = {
      x,
      z,
      dx: t.east - x,
      dz: 26000 - t.north - z,
      width: t.size[0] / 2,
      depth: t.size[2] / 2,
    };
    shifts.push(shift);
    const dest = 'target:' + id;
    lots.set(dest, { dest, shift });
  }
  // Only horizontal offsets matter. The terrain is not loaded at career startup.
  const flat = { groundHeightAt: () => 0, seaLevel: 0, halfExtent: 50000, source: 'authored' };
  const targets = Array.from(cityOrigins.keys(), (id) => {
    const t = TARGETS.find((t) => t.id === id)!;
    return { ...t, x: t.east, z: 26000 - t.north, y: 0, range: 0 };
  });
  const origins = [...cityOrigins.values(), ...civicOrigins];
  for (const [i, site] of citySites({ ...flat, targets }).entries()) {
    const [x, z] = origins[i]!;
    const shift = { x, z, dx: site.x - x, dz: site.z - z, width: 448, depth: 400 };
    shifts.push(shift);
    for (const p of site.objects) {
      if ((CITY_BOXES[p.model]?.[1] ?? 0) > 6)
        lots.set(buildingKey(p.x - shift.dx, p.z - shift.dz), { dest: buildingKey(p.x, p.z), shift });
    }
  }
  const keys = [...damage.keys()].map((k) => k.split(':').map((n) => Number(n) / 10));
  function buildings(plot: Plot) {
    return [...plotBuildings(plot), ...dressVillage(plot, flat).props.filter((p) => OUTBUILDINGS[p.model])];
  }
  for (const [i, [x, z]] of plotOrigins.entries()) {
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
  const completedIds = readCompleted(data.completedIds, data.version);
  let backup: Backup | undefined;
  if (data.beforeReset) {
    const raw = fields(data.beforeReset);
    // Older resets kept clears outside the backup.
    const oldFormat = raw.completedIds === undefined;
    const saved = readCareer(raw, data.version);
    const ids = readCompleted(raw.completedIds, data.version);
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
  return { career, completedIds, damage, treeStrikes, backup, daily: data.daily };
}
