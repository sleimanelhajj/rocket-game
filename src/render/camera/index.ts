/** Camera rigs. Spec: docs/specs/camera.md */
export { ChaseCameraRig } from './chase-camera-rig';
export type { CameraMode, ChaseCameraRigOptions } from './chase-camera-rig';
export {
  headingDirection,
  computeChaseTarget,
  computeLaunchTarget,
  fovForSpeed,
  smoothingFactor,
  dampScalar,
  dampVector3,
  clampAboveGround,
  createCameraState,
  stepCameraState,
} from './chase-camera-math';
export type { CameraState, CameraTarget, GroundHeightFn } from './chase-camera-math';
