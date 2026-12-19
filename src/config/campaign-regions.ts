/** The course is ordered independently of stable save IDs. See campaign-playability.md. */
import { SCOUT_ID, TARGETS } from './target-course';
import { CITY_BOXES, type CitySite } from './city-sites';
import { buildingKey, type DamageMap } from '@/sim/world/building-damage';

// Boundaries follow the first site in each region, even when an earlier mission is inserted.
const regions = new Map([
  [SCOUT_ID, 'Launch valley'],
  [4, 'Western approaches'],
  [13, 'Highland cities'],
  [20, 'Northern airfield'],
  [39, 'Fortress coast'],
]);
export function regionFor(id: number) {
  let part = 0;
  let name = '';
  for (const target of TARGETS) {
    const start = regions.get(target.id);
    if (start) {
      part++;
      name = start;
    }
    if (target.id === id) return `Region ${part} / ${regions.size} · ${name}`;
  }
  return 'Island campaign';
}

export function objectiveRule(id: number) {
  if (id === 12) return 'protect';
  if (id === 20 || id === 40) return 'direct';
  return 'standard';
}
type Point = { x: number; z: number };
export interface Landmark extends Point {
  y: number;
  key: string;
}
export function protectSite(
  site: Point & { id: number },
  cities: readonly Pick<CitySite, 'x' | 'z' | 'radius' | 'objects'>[],
  damage: DamageMap,
): Landmark | undefined {
  if (objectiveRule(site.id) !== 'protect') return;
  let result: Landmark | undefined;
  let best = Infinity;
  for (const city of cities) {
    if (Math.hypot(city.x - site.x, city.z - site.z) > city.radius) continue;
    for (const p of city.objects) {
      const box = CITY_BOXES[p.model];
      if (!box || box[1] <= 6) continue;
      const d = Math.hypot(p.x - site.x, p.z - site.z);
      // Leave enough room for an ordinary late-game blast, even at a fully upgraded radius.
      if (d < 125 || d >= best) continue;
      const key = buildingKey(p.x, p.z);
      if (damage.get(key)?.full) continue;
      result = { x: p.x, y: p.y + box[1], z: p.z, key };
      best = d;
    }
  }
  return result;
}
export function assessMission(
  id: number,
  direct: boolean,
  protectedSite: Landmark | undefined,
  after: DamageMap,
) {
  const rule = objectiveRule(id);
  if (rule === 'direct' && !direct) return 'direct';
  if (rule === 'protect' && protectedSite && after.get(protectedSite.key)?.full) return 'protect';
  return null;
}
export function missionInstruction(id: number, hasLandmark = true) {
  const rule = objectiveRule(id);
  if (rule === 'protect' && hasLandmark) return 'Keep the blue building standing';
  if (rule === 'direct') return 'Direct hit required';
  return '';
}
