/**
 * Handling curves: turn authority vs speed, mass factor, rate caps.
 * Spec: docs/specs/flight-model.md §2.3
 */
import type { MissileParams } from '@/config/missiles';
import { clamp } from '@/core/math';

/** Hermite smoothstep: 0 at `edge0`, 1 at `edge1`. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Turn authority 0..1: rises from stall to corner speed, falls off above it, floored at `minAuthority`. */
export function authority(params: MissileParams, speedMps: number): number {
  const rise = smoothstep(params.stallSpeedMps, params.cornerSpeedMps, speedMps);
  const highSpeed = speedMps > params.cornerSpeedMps ? (params.cornerSpeedMps / speedMps) ** params.highSpeedFalloffExp : 1;
  return Math.max(params.minAuthority, rise * highSpeed);
}

/** (m_ref / m)^k_mass — a heavier missile turns worse. */
export function massFactor(params: MissileParams, massKg: number): number {
  return (params.refMassKg / massKg) ** params.massTurnExponent;
}

/** Max pitch/yaw rate: authority-limited and G-limited (a_lat_max / v). */
export function turnRateCapRadPerS(params: MissileParams, speedMps: number, massKg: number): number {
  const authorityCap = params.peakTurnRateRadPerS * authority(params, speedMps) * massFactor(params, massKg);
  const gLimitCap = params.maxLateralAccelMps2 / Math.max(speedMps, 1);
  return Math.min(authorityCap, gLimitCap);
}

/** Max roll rate (no G-limit: rolling does not turn the flight path). */
export function rollRateCapRadPerS(params: MissileParams, speedMps: number): number {
  return params.peakRollRateRadPerS * authority(params, speedMps);
}

/** Current total mass; the solid booster counts while it is still attached (on the launcher and during boost). */
export function massKg(params: MissileParams, fuelKg: number, boosterAttached = false): number {
  return params.dryMassKg + fuelKg + (boosterAttached ? params.boosterMassKg : 0);
}
