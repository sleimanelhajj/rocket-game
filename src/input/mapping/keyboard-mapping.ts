import type { KeyBindings } from '@/config/controls';
import type { DeviceFrame } from '../types';

const anyHeld = (pressed: ReadonlySet<string>, codes: readonly string[]): boolean => codes.some((c) => pressed.has(c));
const axis = (pressed: ReadonlySet<string>, neg: readonly string[], pos: readonly string[]): number =>
  (anyHeld(pressed, pos) ? 1 : 0) - (anyHeld(pressed, neg) ? 1 : 0);

/** Pure: held key codes → frame. Launch is never set here (edge latch in KeyboardSource). */
export const mapKeyboard = (pressed: ReadonlySet<string>, b: KeyBindings): DeviceFrame => ({
  pitch: axis(pressed, b.pitchDown, b.pitchUp),
  yaw: axis(pressed, b.yawLeft, b.yawRight),
  roll: axis(pressed, b.rollLeft, b.rollRight),
  throttleRate: axis(pressed, b.throttleDown, b.throttleUp),
  throttleSet: null,
  launch: false,
  boost: false,
});

/** Pause is consumed by the screen controller, never by the simulation. */
export const boundCodes = (b: KeyBindings): ReadonlySet<string> =>
  new Set(Object.values(b).flat().filter((code) => !b.pause.includes(code)));
