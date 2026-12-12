import { clamp } from '@/core';
import type { ControlsConfig, NormalizedRect } from '@/config/controls';
import { shapeStick } from './shaping';

type TouchConfig = ControlsConfig['touch'];
export type TouchZone = 'stick' | 'throttle' | 'launch';

const inside = (x: number, y: number, r: NormalizedRect): boolean => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** Normalized viewport point (y from top) → zone. Priority on overlap: launch > throttle > stick. */
export const hitTestTouchZone = (nx: number, ny: number, zones: TouchConfig['zones']): TouchZone | null => {
  if (inside(nx, ny, zones.launch)) return 'launch';
  if (inside(nx, ny, zones.throttle)) return 'throttle';
  if (inside(nx, ny, zones.stick)) return 'stick';
  return null;
};

/** Drag vector in px (screen y down) → pitch/yaw. Drag up = nose up; full at stickRadiusPx. */
export const stickFromDrag = (dxPx: number, dyPx: number, cfg: TouchConfig): { pitch: number; yaw: number } => {
  const s = shapeStick(dxPx / cfg.stickRadiusPx, -dyPx / cfg.stickRadiusPx, cfg.stickDeadZone, cfg.expo);
  return { pitch: s.y + 0, yaw: s.x + 0 };
};

/** Normalized y within the slider zone → throttle (top = 1, bottom = 0), clamped. */
export const throttleFromSlider = (ny: number, zone: NormalizedRect): number =>
  clamp(1 - (ny - zone.y0) / (zone.y1 - zone.y0), 0, 1);
