import { clamp, type ControlState } from '@/core';
import { CONTROLS_CONFIG, type ControlSettings } from '@/config/controls';
import type { DeviceFrame } from '../types';
import { integrateThrottle } from './shaping';

type AxisKey = 'pitch' | 'yaw' | 'roll';

/** Clamp to ±1 and normalize −0 to 0 (keeps the ControlState stream replay/hash friendly). */
const axis = (v: number): number => clamp(v, -1, 1) + 0;

/** Largest magnitude wins; ties keep the earlier frame. */
const pickAxis = (frames: readonly DeviceFrame[], key: AxisKey): number => {
  let best = 0;
  for (const f of frames) if (Math.abs(f[key]) > Math.abs(best)) best = f[key];
  return best;
};

const mergeThrottle = (
  frames: readonly DeviceFrame[],
  prev: number,
  ratePerS: number,
  dtS: number,
  step: number,
): number => {
  let set: number | null = null;
  let rate = 0;
  let presses = 0;
  for (const f of frames) {
    if (f.throttleSet !== null) set = f.throttleSet;
    rate += f.throttleRate;
    presses += f.throttleStep ?? 0;
  }
  const value = set ?? (step ? prev + presses * step : integrateThrottle(prev, rate, ratePerS, dtS));
  // Fractional keyboard ticks and fixed steps must reach true idle and full throttle.
  if (value <= 1e-12) return 0;
  if (value >= 1 - 1e-12) return 1;
  return value;
};

/**
 * Pure merge of all device frames into one ControlState. Spec: docs/specs/controls.md §2.2
 * @param prevThrottle throttle from the previous sample (manager-owned state)
 */
export const mergeControls = (
  frames: readonly DeviceFrame[],
  prevThrottle: number,
  settings: ControlSettings,
  throttleRatePerS: number,
  dtS: number,
  stepSize = CONTROLS_CONFIG.throttleStep,
): ControlState => {
  const invert = settings.invertY ? -1 : 1;
  return Object.freeze({
    pitch: axis(pickAxis(frames, 'pitch') * invert * settings.pitchSensitivity),
    yaw: axis(pickAxis(frames, 'yaw') * settings.yawSensitivity),
    roll: axis(pickAxis(frames, 'roll') * settings.rollSensitivity),
    throttle: mergeThrottle(
      frames,
      prevThrottle,
      throttleRatePerS,
      dtS,
      settings.throttleMode === 'steps' ? stepSize : 0,
    ),
    launch: frames.some((f) => f.launch),
    boost: frames.some((f) => f.boost),
  });
};
