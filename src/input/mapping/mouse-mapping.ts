import type { ControlsConfig } from '@/config/controls';
import type { Vec2 } from '../types';

/**
 * Pure pointer-lock virtual stick: add movement (screen y down → up = nose up), clamp to the unit disc,
 * then decay toward centre exponentially (framerate independent).
 */
export const stepMouseStick = (
  stick: Vec2,
  movementXPx: number,
  movementYPx: number,
  dtS: number,
  cfg: ControlsConfig['mouse'],
): Vec2 => {
  let x = stick.x + movementXPx * cfg.sensitivity;
  let y = stick.y - movementYPx * cfg.sensitivity;
  const m = Math.hypot(x, y);
  if (m > 1) {
    x /= m;
    y /= m;
  }
  const decay = Math.exp(-cfg.recenterPerS * dtS);
  return { x: x * decay, y: y * decay };
};
