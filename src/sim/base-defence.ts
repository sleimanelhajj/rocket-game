/** One scripted arcade encounter per flight. Spec: docs/specs/base-defence.md. */
import type { Vector3 } from 'three';
import type { CourseTarget } from '@/config/target-course';
import { HANGAR_ID, MAINTENANCE_ID } from '@/config/airfield';

export type DefencePhase = 'idle' | 'scan' | 'clear' | 'incoming' | 'evaded' | 'hit';
export const DEFENCE_BAND = { low: 250, high: 1800 } as const;
const defended = new Set([5, 20, HANGAR_ID, MAINTENANCE_ID, 39, 28, 43]);
export const isDefended = (id: number | undefined) => id !== undefined && defended.has(id);

// Snap the last tick to one when summing fractional seconds at 60 Hz.
const fraction = (elapsed: number, duration: number) => (elapsed >= duration - 1e-9 ? 1 : elapsed / duration);
const incomingSeconds = 2.4;

// Signed time keeps reversals from carrying over a previous hold.
function hold(previous: number, value: number, dt: number) {
  if (Math.abs(value) < 0.65) return 0;
  return (previous * value > 0 ? previous : 0) + Math.sign(value) * dt;
}

export function createBaseDefence(objective: CourseTarget | undefined) {
  const target = isDefended(objective?.id) ? objective : undefined;
  let phase: DefencePhase = 'idle';
  let elapsed = 0;
  let escapeTime = 0;
  let pitchTime = 0;
  let yawTime = 0;
  const dodge = () => fraction(Math.max(Math.abs(pitchTime), Math.abs(yawTime)), 0.23);
  return {
    target,
    get phase(): DefencePhase {
      return phase;
    },
    get hudPhase(): DefencePhase {
      return phase === 'evaded' && fraction(escapeTime, 1.5) === 1 ? 'idle' : phase;
    },
    get progress() {
      return phase === 'incoming' || phase === 'evaded' || phase === 'hit'
        ? fraction(elapsed, incomingSeconds)
        : 0;
    },
    get dodge() {
      return dodge();
    },
    get evadedProgress() {
      return fraction(escapeTime, 0.6);
    },
    step(p: Vector3, height: number, steering: { pitch: number; yaw: number }, dt: number): boolean {
      if (!target || dt <= 0) return false;
      if (phase === 'idle') {
        if (Math.hypot(p.x - target.x, p.z - target.z) <= Math.min(7200, target.range * 0.85)) phase = 'scan';
      } else if (phase === 'scan') {
        elapsed += dt;
        if (fraction(elapsed, 1.8) === 1) {
          phase = height < DEFENCE_BAND.low || height > DEFENCE_BAND.high ? 'clear' : 'incoming';
          elapsed = 0;
        }
      } else if (phase === 'incoming') {
        const available = Math.min(dt, incomingSeconds - elapsed);
        pitchTime = hold(pitchTime, steering.pitch, available);
        yawTime = hold(yawTime, steering.yaw, available);
        elapsed += dt;
        if (dodge() === 1) phase = 'evaded';
        else if (fraction(elapsed, incomingSeconds) === 1) {
          phase = 'hit';
          return true;
        }
      } else if (phase === 'evaded') escapeTime += dt;
      return false;
    },
  };
}
