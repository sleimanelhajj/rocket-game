/** Distance Run framing. Spec: docs/specs/camera.md §2.5. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CAMERA_CONFIG } from '@/config/camera';
import { lerp, type KinematicSnapshot, type Pose } from '@/core';
import { clampAboveGround, type GroundHeightFn } from './chase-camera-math';
import { ChaseCameraRig } from './chase-camera-rig';

const UP = new Vector3(0, 1, 0);
const PAD_BACK_M = 19;
const PAD_SIDE_M = 5;
const PAD_HEIGHT_M = 3.5;
const CHASE_START_S = 1.35;
const PAD_CENTER_Y = 0.28; // Normalized device coordinates, positive toward the top.
const MIN_FRAMING_ASPECT = 0.68;
const ROLL_BLEND = Math.cos(MathUtils.degToRad(6));
const ROLL_HOLD = Math.cos(MathUtils.degToRad(2));

/** Look forward over the player's back and ease directly into the sandbox chase view. */
export class DistanceCamera {
  private readonly chase: ChaseCameraRig;
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly eye = new Vector3();
  private readonly lead = new Vector3();
  private readonly aim = new Vector3();
  private readonly stableUp = new Vector3();
  private previousRoll = 0;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly groundHeightAt: GroundHeightFn,
  ) {
    this.chase = new ChaseCameraRig({ camera, groundHeightAt });
  }

  update(padPose: Pose, snapshot: KinematicSnapshot, ageS: number, dtS: number): void {
    const { camera, forward, side, eye, aim, lead } = this;
    const { position } = snapshot;
    if (ageS <= 0) {
      this.chase.reset();
      this.stableUp.set(0, 0, 0);
    } else this.chase.updateChase(snapshot, dtS);
    if (ageS >= CHASE_START_S) {
      this.stabilizeRoll();
      return;
    }

    const blend = MathUtils.smootherstep(ageS, 0, CHASE_START_S);
    forward.set(0, 0, 1).applyQuaternion(padPose.orientation).setY(0);
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
    else forward.normalize();
    side.crossVectors(UP, forward);

    const scale = Math.max(1, MIN_FRAMING_ASPECT / camera.aspect);
    eye
      .copy(position)
      .addScaledVector(forward, -PAD_BACK_M * scale)
      .addScaledVector(side, PAD_SIDE_M * scale)
      .addScaledVector(UP, PAD_HEIGHT_M * scale);

    // Blend look-ahead relative to the subject so steep starts stay in frame.
    if (blend > 0) {
      aim.subVectors(position, camera.position).normalize();
      camera.getWorldDirection(lead).sub(aim);
      eye.lerp(camera.position, blend);
    }
    camera.position.copy(eye);
    clampAboveGround(camera.position, this.groundHeightAt, CAMERA_CONFIG.groundClearanceM);

    const fov = lerp(CAMERA_CONFIG.launch.fovDeg, camera.fov, blend);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    aim.subVectors(position, camera.position).normalize().addScaledVector(lead, blend);
    camera.lookAt(aim.add(camera.position));
    // Pitch down just enough to lift the subject above the pad controls at any aspect ratio.
    const halfHeight = Math.tan(MathUtils.degToRad(fov / 2));
    camera.rotateX(-Math.atan(PAD_CENTER_Y * (1 - blend) * halfHeight));
    this.stabilizeRoll();
  }

  /** Hold the last eye position and FOV while the final effect plays. */
  impact(finalPosition: Vector3): void {
    this.camera.lookAt(finalPosition);
    this.stabilizeRoll();
  }

  /** Near vertical, world up cannot reliably distinguish the top and bottom of the screen. */
  private stabilizeRoll(): void {
    const { camera, stableUp } = this;
    const vertical = Math.abs(this.forward.set(0, 0, -1).applyQuaternion(camera.quaternion).y);
    if (vertical <= ROLL_BLEND || stableUp.lengthSq() === 0) {
      stableUp.copy(UP).applyQuaternion(camera.quaternion);
      this.previousRoll = 0;
      return;
    }
    // Project the last stable up onto the current image plane. Roll alone preserves the aim.
    const right = this.side.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = this.aim.copy(UP).applyQuaternion(camera.quaternion);
    const angle = Math.atan2(-stableUp.dot(right), stableUp.dot(up));
    // Keep the same branch across ±π while fading out the correction.
    const turn = 2 * Math.PI;
    const roll = angle + turn * Math.round((this.previousRoll - angle) / turn);
    this.previousRoll = vertical >= ROLL_HOLD ? 0 : roll;
    camera.rotateZ(roll * MathUtils.smootherstep(vertical, ROLL_BLEND, ROLL_HOLD));
  }
}
