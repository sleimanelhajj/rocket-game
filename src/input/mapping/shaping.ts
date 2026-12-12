import { clamp } from '@/core';
import type { Vec2 } from '../types';

/** Scalar dead zone with rescale: |v| < dz → 0, else sign·(|v| − dz)/(1 − dz), clamped to ±1. */
export const applyDeadZone = (v: number, deadZone: number): number => {
  const m = Math.abs(v);
  if (m < deadZone || m === 0) return 0;
  return Math.sign(v) * Math.min(1, (m - deadZone) / (1 - deadZone));
};

/** Radial dead zone for 2D sticks; keeps direction, rescales and limits magnitude to 1. */
export const applyRadialDeadZone = (x: number, y: number, deadZone: number): Vec2 => {
  const m = Math.hypot(x, y);
  if (m < deadZone || m === 0) return { x: 0, y: 0 };
  const scaled = Math.min(1, (m - deadZone) / (1 - deadZone));
  return { x: (x / m) * scaled, y: (y / m) * scaled };
};

/** Expo response curve: (1 − e)·x + e·x³. */
export const applyExpo = (x: number, expo: number): number => (1 - expo) * x + expo * x * x * x;

/** Dead zone + expo on a 2D stick (expo applied to the magnitude, direction preserved). */
export const shapeStick = (x: number, y: number, deadZone: number, expo: number): Vec2 => {
  const dz = applyRadialDeadZone(x, y, deadZone);
  const m = Math.hypot(dz.x, dz.y);
  if (m === 0) return dz;
  const k = applyExpo(m, expo) / m;
  return { x: dz.x * k, y: dz.y * k };
};

/** throttle += clamp(rate, ±1) · ratePerS · dt, clamped to 0..1. */
export const integrateThrottle = (current: number, rate: number, ratePerS: number, dtS: number): number =>
  clamp(current + clamp(rate, -1, 1) * ratePerS * dtS, 0, 1);
