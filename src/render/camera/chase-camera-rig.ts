import { PerspectiveCamera, type Vector3 } from 'three';
import type { KinematicSnapshot, Pose } from '@/core';
import { CAMERA_CONFIG, type CameraConfig } from '@/config/camera';
import { GAME_CONFIG } from '@/config/game';
import {
  computeChaseTarget,
  computeLaunchTarget,
  createCameraState,
  stepCameraState,
  type CameraTarget,
  type GroundHeightFn,
} from './chase-camera-math';

export type CameraMode = 'launch' | 'chase';

export interface ChaseCameraRigOptions {
  readonly camera?: PerspectiveCamera;
  readonly config?: CameraConfig;
  /** Terrain height query (e.g. WorldQuery.groundHeightAt). Default: flat ground at y = 0. */
  readonly groundHeightAt?: GroundHeightFn;
}

/** Thin Three.js wrapper applying the pure camera math to a PerspectiveCamera. Spec: docs/specs/camera.md */
export class ChaseCameraRig {
  readonly camera: PerspectiveCamera;
  private readonly config: CameraConfig;
  private readonly groundHeightAt: GroundHeightFn;
  private readonly state = createCameraState();
  private readonly target: CameraTarget = createCameraState();
  private currentMode: CameraMode = 'launch';

  constructor(opts: ChaseCameraRigOptions = {}) {
    this.config = opts.config ?? CAMERA_CONFIG;
    this.groundHeightAt = opts.groundHeightAt ?? (() => 0);
    this.camera =
      opts.camera ??
      new PerspectiveCamera(this.config.chase.baseFovDeg, 1, this.config.nearM, this.config.farM);
  }

  get mode(): CameraMode {
    return this.currentMode;
  }

  /** Switch mode. `snap` jumps on the next update; otherwise the camera glides to the new framing. */
  setMode(mode: CameraMode, snap = false): void {
    this.currentMode = mode;
    if (snap) this.reset();
  }

  /** Next update snaps to its target (e.g. on run restart). */
  reset(): void {
    this.state.initialized = false;
  }

  updateChase(snapshot: KinematicSnapshot, dtS: number, displacement?: Vector3): void {
    // Carry both points together so following a moving subject preserves turn smoothing.
    if (displacement && this.state.initialized && dtS > 0) {
      this.state.position.add(displacement);
      this.state.lookAt.add(displacement);
    }
    this.apply(computeChaseTarget(snapshot, this.config.chase, this.target), dtS);
  }

  updateLaunch(launcher: Pose, dtS: number): void {
    this.apply(computeLaunchTarget(launcher, this.config.launch, this.target), dtS);
  }

  setViewDistance(distanceM: number): void {
    const far = distanceM * GAME_CONFIG.cameraFarMultiplier;
    if (this.camera.far === far) return;
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    // No GPU resources owned.
  }

  private apply(target: CameraTarget, dtS: number): void {
    const c = this.config;
    stepCameraState(this.state, target, dtS, c.smoothing, this.groundHeightAt, c.groundClearanceM, c.maxDtS);
    this.camera.position.copy(this.state.position);
    this.camera.lookAt(this.state.lookAt);
    if (Math.abs(this.camera.fov - this.state.fovDeg) > 1e-4) {
      this.camera.fov = this.state.fovDeg;
      this.camera.updateProjectionMatrix();
    }
  }
}
