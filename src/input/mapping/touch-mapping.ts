import type { ControlsConfig } from '@/config/controls';
import { shapeStick } from './shaping';

type TouchConfig = ControlsConfig['touch'];
/** Drag vector in px (screen y down) → pitch/yaw. Drag up = nose up; full at stickRadiusPx. */
export const stickFromDrag = (
  dxPx: number,
  dyPx: number,
  cfg: TouchConfig,
): { pitch: number; yaw: number } => {
  const s = shapeStick(dxPx / cfg.stickRadiusPx, -dyPx / cfg.stickRadiusPx, cfg.stickDeadZone, cfg.expo);
  return { pitch: s.y + 0, yaw: s.x + 0 };
};
