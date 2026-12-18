/** Scripted last mission. See docs/specs/last-stand.md. */
import { VEHICLES, type Career } from './career';
import type { CourseTarget } from './target-course';

export const COURSE_RANGE = 20_000;
export const VICTORY_HOLD_S = 0.9;
export const SHIELD_RADIUS = 2000;
export const ZONE_RADIUS = 550;
export interface Finale {
  readonly base: CourseTarget;
  readonly zone: CourseTarget;
  readonly active: boolean;
  readonly armed: boolean;
}
type Point = Pick<CourseTarget, 'x' | 'z'>;
type Position = Point & Pick<CourseTarget, 'y'>;
export function insideShield(base: Position, p: Position) {
  return (base.x - p.x) ** 2 + (base.z - p.z) ** 2 + (base.y - p.y) ** 2 <= SHIELD_RADIUS ** 2;
}
export function inZone(zone: Point, p: Point) {
  return (zone.x - p.x) ** 2 + (zone.z - p.z) ** 2 <= ZONE_RADIUS ** 2;
}
export function canEquip(profile: Career) {
  return profile.vehicle === VEHICLES.length - 1 && profile.levels.warhead === VEHICLES[profile.vehicle]!.cap;
}
export function outerZone(base: CourseTarget, heightAt: (x: number, z: number) => number): CourseTarget {
  const offset = 3000;
  const z = base.z + offset;
  return {
    ...base,
    name: 'Voss · Outer zone',
    north: base.north - offset,
    range: base.range - offset,
    z,
    y: heightAt(base.x, z),
    size: [ZONE_RADIUS * 2, 1, ZONE_RADIUS * 2],
  };
}
