import type { ControlsConfig } from '@/config/controls';
import { applyDeadZone } from './shaping';

export interface GyroNeutral {
  readonly beta: number;
  readonly gamma: number;
}

/**
 * Pure: DeviceOrientation beta/gamma (deg) relative to a calibrated neutral → pitch/yaw.
 * Top edge tilted toward the player = nose up; tilt right = yaw right. Portrait orientation.
 */
export const mapGyro = (
  betaDeg: number,
  gammaDeg: number,
  neutral: GyroNeutral,
  cfg: ControlsConfig['gyro'],
): { pitch: number; yaw: number } => ({
  pitch: applyDeadZone((betaDeg - neutral.beta) / cfg.maxTiltDeg, cfg.deadZone) + 0,
  yaw: applyDeadZone((gammaDeg - neutral.gamma) / cfg.maxTiltDeg, cfg.deadZone) + 0,
});
