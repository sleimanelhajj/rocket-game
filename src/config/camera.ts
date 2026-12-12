/**
 * Camera tuning. Mirrors docs/specs/camera.md §3 — change the spec first.
 */
export interface ChaseCameraConfig {
  readonly distanceM: number;
  readonly heightM: number;
  readonly lookAheadM: number;
  readonly lookHeightM: number;
  readonly velocityBlendSpeedMps: number;
  readonly baseFovDeg: number;
  readonly maxFovDeg: number;
  readonly fovSpeedMinMps: number;
  readonly fovSpeedMaxMps: number;
}

export interface LaunchCameraConfig {
  readonly sideOffsetM: number;
  readonly heightM: number;
  readonly backOffsetM: number;
  readonly lookHeightM: number;
  readonly fovDeg: number;
}

export interface CameraSmoothingConfig {
  readonly positionRatePerS: number;
  readonly lookAtRatePerS: number;
  readonly fovRatePerS: number;
}

export interface CameraConfig {
  readonly chase: ChaseCameraConfig;
  readonly launch: LaunchCameraConfig;
  readonly smoothing: CameraSmoothingConfig;
  readonly maxDtS: number;
  readonly groundClearanceM: number;
  readonly nearM: number;
  readonly farM: number;
}

export const CAMERA_CONFIG: CameraConfig = {
  chase: {
    distanceM: 14,
    heightM: 4,
    lookAheadM: 20,
    lookHeightM: 1,
    velocityBlendSpeedMps: 30,
    baseFovDeg: 60,
    maxFovDeg: 75,
    fovSpeedMinMps: 50,
    fovSpeedMaxMps: 340,
  },
  launch: { sideOffsetM: 22, heightM: 5, backOffsetM: 6, lookHeightM: 3, fovDeg: 50 },
  smoothing: { positionRatePerS: 10, lookAtRatePerS: 14, fovRatePerS: 3 },
  maxDtS: 0.1,
  groundClearanceM: 1.5,
  nearM: 0.5,
  farM: 20000,
};
