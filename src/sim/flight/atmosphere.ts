/**
 * Air density and derived speeds. Spec: docs/specs/flight-model.md §2.4 step 6
 */
import type { MissileParams } from '@/config/missiles';
import { AIR_DENSITY_SCALE_HEIGHT_M, AIR_DENSITY_SEA_LEVEL_KG_M3 } from '@/config/flight';

/** Exponential atmosphere; altitude is measured above sea level (below sea level = sea-level density). */
export function airDensity(altitudeAboveSeaM: number): number {
  return AIR_DENSITY_SEA_LEVEL_KG_M3 * Math.exp(-Math.max(0, altitudeAboveSeaM) / AIR_DENSITY_SCALE_HEIGHT_M);
}

/** Level-flight top speed at full throttle where thrust = drag (zero AoA). */
export function terminalSpeedMps(params: MissileParams, altitudeAboveSeaM: number): number {
  return Math.sqrt(params.maxThrustN / (0.5 * airDensity(altitudeAboveSeaM) * params.dragAreaM2));
}
