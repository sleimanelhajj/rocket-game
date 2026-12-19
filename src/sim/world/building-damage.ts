/** Saved impact patterns, independent of streaming and camera state. See building-damage.md. */
import { civilianPlots, plotBuildings, STRUCTURE_BOXES } from '@/config/civilian-sites';
import { HANGAR_ID, MAINTENANCE_ID, jetKey, parkedJets, reachedJet } from '@/config/airfield';
import { citySites, CITY_BOXES, type CitySite } from '@/config/city-sites';
import { dressVillage } from '@/config/village-dressing';
import type { CourseTarget } from '@/config/target-course';
import type { WorldQuery } from './types';

type Point = { x: number; y: number; z: number };
type Dimensions = readonly [number, number, number];
export type TreeStrike = Readonly<Point & { radius: number; power: number; terrainContact?: boolean }>;
export type BuildingDamage = TreeStrike & { readonly full: boolean };
export type DamageMap = ReadonlyMap<string, BuildingDamage>;
export const NO_DAMAGE: DamageMap = new Map();
export const buildingKey = (x: number, z: number) => Math.round(x * 10) + ':' + Math.round(z * 10);
export const RUBBLE_HEIGHT = 1.8;
export const OUTBUILDINGS: Readonly<Record<string, Dimensions>> = {
  Byre: [9.91, 12.11, 7.98],
  Shed: [10.56, 12.38, 7.7],
  Bridge: [5.22, 2.41, 7.16],
};
const MAX_STRIKES = 8192;
export const NO_STRIKES: readonly TreeStrike[] = [];
function validStrike(hit: TreeStrike) {
  const { x, y, z, radius, power } = hit;
  return (
    [x, y, z, radius, power].every((n) => Number.isFinite(n) && Math.abs(n) <= 100000) &&
    radius >= 10 &&
    radius <= 720 &&
    power >= 1 &&
    power <= 2
  );
}
export function readStrikes(raw: unknown): readonly TreeStrike[] {
  if (!Array.isArray(raw)) return NO_STRIKES;
  const out: TreeStrike[] = [];
  for (const hit of raw.slice(0, MAX_STRIKES)) {
    if (!hit || !validStrike(hit)) continue;
    const { x, y, z, radius, power } = hit;
    const contact = typeof hit.terrainContact === 'boolean' ? { terrainContact: hit.terrainContact } : {};
    out.push({ x, y, z, radius, power, ...contact });
  }
  return out.length ? out : NO_STRIKES;
}
export function recordStrike(
  previous: readonly TreeStrike[],
  at: Point,
  radius: number,
  power: number,
  terrainContact?: boolean,
): readonly TreeStrike[] {
  const { x, y, z } = at;
  // A previously cleared footprint keeps its original fall directions.
  if (
    previous.length >= MAX_STRIKES ||
    previous.some(
      (s) =>
        (!terrainContact || (s.terrainContact && x === s.x && z === s.z)) &&
        s.radius >= radius &&
        Math.hypot(s.x - x, s.y - y, s.z - z) <= s.radius - radius,
    )
  )
    return previous;
  return [
    ...previous,
    { x, y, z, radius, power, ...(terrainContact === undefined ? {} : { terrainContact }) },
  ];
}

const aircraftKeys = new Set(
  [HANGAR_ID, MAINTENANCE_ID].flatMap((id) => parkedJets(id).map((jet) => jetKey(id, jet))),
);

export function readDamage(raw: unknown): DamageMap {
  if (!Array.isArray(raw)) return NO_DAMAGE;
  const out = new Map<string, BuildingDamage>();
  for (const pair of raw.slice(0, 8192)) {
    if (!Array.isArray(pair)) continue;
    const [key, hit] = pair;
    if (typeof key !== 'string' || !hit) continue;
    if (aircraftKeys.has(key) ? hit.full !== true : !/^(target:\d{1,2}|-?\d{1,7}:-?\d{1,7})$/.test(key))
      continue;
    const { x, y, z, radius, power, full } = hit;
    if (validStrike(hit) && typeof full === 'boolean') out.set(key, { x, y, z, radius, power, full });
  }
  return out.size ? out : NO_DAMAGE;
}

/** Game metres per playback second. A larger front clears the same framing on the same beat. */
export function frontSpeed(radius: number) {
  return 45 + radius * 2.8;
}

export function fullyBroken(fraction: number, y: number, box: Dimensions, radius: number, power: number) {
  return (
    fraction < 0.36 &&
    (power >= 1.6 ||
      radius * (1 - fraction) > Math.max(box[0], box[2]) * 0.9 ||
      (fraction < 0.1 && y < box[1] * 0.85))
  );
}
const COMPOUND = 'target:43';
export function baseIntegrity(damage: DamageMap) {
  const hit = damage.get(COMPOUND);
  return !hit ? 100 : hit.full ? 0 : 50;
}
export function recordBaseHit(previous: DamageMap, strike: TreeStrike, warhead: number): DamageMap {
  return new Map(previous).set(COMPOUND, { ...strike, full: previous.has(COMPOUND) || warhead >= 40 });
}
export function damageAfter(
  world: WorldQuery & { source?: string; cities?: readonly CitySite[]; targets?: readonly CourseTarget[] },
  previous: DamageMap,
  at: Point,
  radius: number,
  power: number,
  hit?: CourseTarget | null,
): DamageMap {
  let next: Map<string, BuildingDamage> | undefined;
  function affect(p: Point, box: Dimensions, yaw: number, key: string, course = false, direct = false) {
    const old = previous.get(key);
    if (old?.full) return;
    const dx = at.x - p.x,
      dz = at.z - p.z,
      dy = at.y - p.y;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const d = Math.hypot(
      Math.max(0, Math.abs(dx * c - dz * s) - box[0] / 2),
      Math.max(0, -dy, dy - box[1]),
      Math.max(0, Math.abs(dx * s + dz * c) - box[2] / 2),
    );
    if (!direct && d >= radius) return;
    const full =
      (direct && d / radius < 0.36) ||
      (!!old && d / radius < 0.12) ||
      (course
        ? d / radius < 0.36 && radius >= Math.hypot(dx, dz) + Math.min(box[0], box[2]) * 0.3
        : fullyBroken(d / radius, dy, box, radius, power));
    (next ??= new Map(previous)).set(key, { x: at.x, y: at.y, z: at.z, radius, power, full });
    return full ? undefined : next;
  }
  for (const t of world.targets ?? []) {
    if (t.id === 43) continue;
    if (t.model === 'Radar' && hit?.id === t.id) {
      const key = 'target:' + t.id;
      if (!previous.has(key))
        (next ??= new Map(previous)).set(key, { x: at.x, y: at.y, z: at.z, radius, power, full: true });
      continue;
    }
    if (t.model !== 'Barracks' && t.model !== 'Hangar' && t.model !== 'Headquarters') continue;
    const partial = affect(t, t.size, 0, 'target:' + t.id, true, hit?.id === t.id);
    if (!partial || t.model !== 'Hangar') continue;
    for (const jet of parkedJets(t.id)) {
      const key = jetKey(t.id, jet);
      if (
        !previous.has(key) &&
        reachedJet(at.x - t.x - jet.x, at.y - t.y - jet.y, at.z - t.z - jet.z, radius)
      )
        partial.set(key, { x: at.x, y: at.y, z: at.z, radius, power, full: true });
    }
  }
  if (world.source === 'authored' && world.halfExtent >= 20000) {
    for (const site of citySites(world)) {
      if (Math.hypot(at.x - site.x, at.z - site.z) > site.radius + radius) continue;
      for (const p of site.objects) {
        const box = CITY_BOXES[p.model];
        if (!box || box[1] <= 6) continue;
        const key = buildingKey(p.x, p.z);
        const direct =
          (hit?.model === 'Safehouse' || hit?.model === 'Command') && buildingKey(hit.x, hit.z) === key;
        affect({ ...p, y: p.y + 0.12 }, box, p.yaw, key, false, direct);
      }
    }
    for (const plot of civilianPlots) {
      if (Math.abs(at.x - plot.x) > radius + 260 || Math.abs(at.z - plot.z) > radius + 480) continue;
      for (const p of [...plotBuildings(plot), ...dressVillage(plot, world).props]) {
        if (p.model === 'Turbine') continue;
        const box = STRUCTURE_BOXES[p.model] ?? OUTBUILDINGS[p.model];
        if (!box) continue;
        affect(
          { ...p, y: world.groundHeightAt(p.x, p.z) + (p.model === 'Bridge' ? 0.23 : 0) },
          box,
          p.yaw,
          buildingKey(p.x, p.z),
          false,
          hit?.model === 'Command' && buildingKey(hit.x, hit.z) === buildingKey(p.x, p.z),
        );
      }
    }
  }
  return next ?? previous;
}

export function damagedTarget(t: CourseTarget, damage: DamageMap): CourseTarget {
  const key = t.model === 'Safehouse' || t.model === 'Command' ? buildingKey(t.x, t.z) : 'target:' + t.id;
  if (damage.get(key)?.full) return { ...t, size: [t.size[0], RUBBLE_HEIGHT, t.size[2]] };
  if (t.model === 'Hangar') {
    const wreckedJets = parkedJets(t.id)
      .filter((jet) => damage.has(jetKey(t.id, jet)))
      .map((jet) => jet.model);
    if (wreckedJets.length) return { ...t, wreckedJets };
  }
  return t;
}
