import type { ControlsConfig } from '@/config/controls';
import type { DeviceFrame } from '../types';
import { applyDeadZone, applyExpo, shapeStick } from './shaping';

/** Structural subset of the DOM Gamepad, so mapping is testable in Node. */
export interface GamepadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

type GamepadConfig = ControlsConfig['gamepad'];

const axisAt = (p: GamepadLike, i: number): number => p.axes[i] ?? 0;
const buttonValue = (p: GamepadLike, i: number): number => p.buttons[i]?.value ?? 0;
const buttonPressed = (p: GamepadLike, i: number): boolean => p.buttons[i]?.pressed ?? false;

/** Pure: standard-mapping gamepad → frame (launch handled by GamepadSource's edge detector). */
export const mapGamepad = (p: GamepadLike, cfg: GamepadConfig): DeviceFrame => {
  // Gamepad Y axis is -1 when pushed up; up = nose up.
  const stick = shapeStick(axisAt(p, cfg.axes.yaw), -axisAt(p, cfg.axes.pitch), cfg.stickDeadZone, cfg.expo);
  const roll = applyExpo(applyDeadZone(axisAt(p, cfg.axes.roll), cfg.stickDeadZone), cfg.expo);
  const up = applyDeadZone(buttonValue(p, cfg.buttons.throttleUp), cfg.triggerDeadZone);
  const down = applyDeadZone(buttonValue(p, cfg.buttons.throttleDown), cfg.triggerDeadZone);
  return {
    pitch: stick.y + 0,
    yaw: stick.x + 0,
    roll: roll + 0,
    throttleRate: up - down,
    throttleSet: null,
    launch: false,
    boost: buttonPressed(p, cfg.buttons.boost),
  };
};

export const gamepadLaunchHeld = (p: GamepadLike, cfg: GamepadConfig): boolean => buttonPressed(p, cfg.buttons.launch);
