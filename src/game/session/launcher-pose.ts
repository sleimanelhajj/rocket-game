import { Euler, Quaternion, Vector3 } from 'three';
import { DEG2RAD, type Pose } from '@/core';
import type { LauncherConfig } from '@/config/launcher';

export interface LaunchPad {
  readonly x: number;
  readonly z: number;
  readonly heightM: number;
}

export function computeLauncherPose(pad: LaunchPad, launcher: LauncherConfig): Pose {
  const orientation = new Quaternion().setFromEuler(
    new Euler(-launcher.elevationDeg * DEG2RAD, launcher.headingDeg * DEG2RAD, 0, 'YXZ'),
  );
  return { position: new Vector3(pad.x, pad.heightM + launcher.railHeightM, pad.z), orientation };
}
