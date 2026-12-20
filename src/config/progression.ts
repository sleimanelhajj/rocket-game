/** Shared Distance Run milestones and garage previews. Spec: arc-run.md §3. */
import { droneAirframe } from './drone-airframes';

export const MAX_LEVEL = 40;
export const MACH_ONE = 340;
export const CONTROL_UNLOCKS = [1, 14, 28] as const;

export function controlStage(level: number): 0 | 1 | 2 | 3 {
  const [horizontal, vertical, wing] = CONTROL_UNLOCKS;
  return level >= wing ? 3 : level >= vertical ? 2 : level >= horizontal ? 1 : 0;
}

export const fuelSeconds = (level: number) => 4 + (level + Math.min(8, level) + Math.min(12, level)) / 10;
export const speedLimit = (level: number) =>
  Math.round(42 * ((3 * MACH_ONE) / 42) ** (level / MAX_LEVEL) + Math.max(0, 8 - Math.abs(8 - level)));

/** Travel is slower in Chapter 2. Steering and the HUD clock stay in real time. */
export const travelScaleFor = (drone = false, vehicle = 0) => (drone ? droneAirframe(vehicle).speedScale : 1);
export function fuelCapacity(level: number, vehicle: number, drone = false) {
  const endurance = drone ? droneAirframe(vehicle).endurance : 1;
  return fuelSeconds(level) * endurance;
}
