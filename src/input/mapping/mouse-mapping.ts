import { CONTROLS_CONFIG } from '@/config/controls';
import type { Vec2 } from '../types';
import { shapeStick } from './shaping';

const cfg = CONTROLS_CONFIG.mouse;

/** Canvas centre is neutral. The same fraction of the short side gives the same response at any resolution. */
export function mouseAim(
  clientX: number,
  clientY: number,
  { left, top, width, height }: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  sensitivity: number,
): Vec2 {
  const radius = Math.max(1, Math.min(width, height) * cfg.radiusFraction);
  const gain = sensitivity / cfg.sensitivity / radius;
  return shapeStick(
    (clientX - left - width / 2) * gain,
    (top + height / 2 - clientY) * gain,
    cfg.deadZone,
    cfg.expo,
  );
}

/** The simulation already brakes on release. Don't delay that with a second filter. */
export function stepMouseStick(stick: Vec2, aim: Vec2, dtS: number): Vec2 {
  if (!aim.x && !aim.y) return aim;
  const blend = 1 - Math.exp(-cfg.responsePerS * dtS);
  return { x: stick.x + (aim.x - stick.x) * blend, y: stick.y + (aim.y - stick.y) * blend };
}
