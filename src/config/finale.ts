/** Scripted last mission. See docs/specs/last-stand.md. */
import { VEHICLES, type Career } from './career';
import type { CourseTarget } from './target-course';

export const COURSE_RANGE = 12_000;
export const VICTORY_HOLD_S = 1;
export const SHIELD_RADIUS = 1000;
export const ZONE_RADIUS = 400;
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
export const INTERCEPT_SECONDS = 0.72;
export function finaleReady(profile: Career) {
  return canEquip(profile) && profile.levels.fuel === 40 && profile.levels.propulsion === 40;
}
export function outerZone(base: CourseTarget, heightAt: (x: number, z: number) => number): CourseTarget {
  const offset = 1500;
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
