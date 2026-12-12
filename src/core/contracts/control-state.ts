/**
 * Device-independent player intent, sampled once per sim tick.
 * Produced by src/input, consumed by src/sim. Spec: docs/specs/controls.md
 * All axes are normalized.
 */
export interface ControlState {
  /** -1 (nose down) .. +1 (nose up) */
  readonly pitch: number;
  /** -1 (turn left) .. +1 (turn right) */
  readonly yaw: number;
  /** -1 (roll left) .. +1 (roll right); optional for arcade control, 0 if unused */
  readonly roll: number;
  /** 0 .. 1 engine power setting */
  readonly throttle: number;
  /** true on the tick the player requests launch */
  readonly launch: boolean;
  /** true while boost/afterburner is held (reserved, Stage 4+) */
  readonly boost: boolean;
}

export const NEUTRAL_CONTROLS: ControlState = Object.freeze({
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttle: 1,
  launch: false,
  boost: false,
});
