/** Distance Run framing. Spec: docs/specs/camera.md §2.5. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CAMERA_CONFIG } from '@/config/camera';
import { MACH_ONE } from '@/config/progression';
import { lerp, type KinematicSnapshot, type Pose } from '@/core';
import { clampAboveGround, type GroundHeightFn } from './chase-camera-math';
import { ChaseCameraRig } from './chase-camera-rig';
import type { CourseTarget } from '@/config/target-course';
import { frameSignatureImpact } from './signature-impact';

const UP = new Vector3(0, 1, 0);
const PAD_BACK_M = 19;
const PAD_SIDE_M = 5;
const PAD_CENTER_S = 0.65;
const PAD_HEIGHT_M = 3.5;
const CHASE_START_S = 1.35;
const PAD_CENTER_Y = 0.28; // Normalized device coordinates, positive toward the top.
const MIN_FRAMING_ASPECT = 0.68;
const FOLLOW_START_MPS = 75;
const FOLLOW_FULL_MPS = 200;
const PULLBACK_M = 1.4;
const PULLBACK_FULL_MPS = 3 * MACH_ONE;
const ROLL_BLEND = Math.cos(MathUtils.degToRad(6));
const ROLL_HOLD = Math.cos(MathUtils.degToRad(2));

/** Look forward over the player's back and ease directly into the chase view. */
export class DistanceCamera {
  private readonly chase: ChaseCameraRig;
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly eye = new Vector3();
  private readonly lead = new Vector3();
  private readonly aim = new Vector3();
  private readonly stableUp = new Vector3();
  private readonly previousSubject = new Vector3();
  private readonly displacement = new Vector3();
  private follow = 0;
  private pullbackM = 0;
  private previousRoll = 0;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly groundHeightAt: GroundHeightFn,
    private readonly reducedMotion: { readonly matches: boolean } | undefined = globalThis.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ),
  ) {
    this.chase = new ChaseCameraRig({ camera, groundHeightAt });
  }

  update(padPose: Pose, snapshot: KinematicSnapshot, ageS: number, dtS: number): void {
    const { camera, forward, side, eye, aim, lead } = this;
    const { position } = snapshot;
    if (ageS <= 0) {
      this.chase.reset();
      this.stableUp.set(0, 0, 0);
      this.follow = 0;
      this.pullbackM = 0;
    } else {
      const speed = snapshot.velocity.length();
      this.follow = MathUtils.smoothstep(speed, FOLLOW_START_MPS, FOLLOW_FULL_MPS);
      const shift =
        this.follow > 0
          ? this.displacement.subVectors(position, this.previousSubject).multiplyScalar(this.follow)
          : undefined;
      this.chase.updateChase(snapshot, dtS, shift);
      // The rig writes a fresh eye each frame. This offset never accumulates or changes the aim.
      if (this.reducedMotion?.matches) this.pullbackM = 0;
      else if (dtS > 0)
        this.pullbackM = PULLBACK_M * MathUtils.smoothstep(speed, FOLLOW_FULL_MPS, PULLBACK_FULL_MPS);
      if (this.pullbackM > 0) {
        camera.translateZ(this.pullbackM);
        clampAboveGround(camera.position, this.groundHeightAt, CAMERA_CONFIG.groundClearanceM);
      }
    }
    this.previousSubject.copy(position);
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
    // Lose the oblique view of the fins before the chase rig finishes settling.
    const padSide = PAD_SIDE_M * (1 - MathUtils.smootherstep(ageS, 0, PAD_CENTER_S));
    eye
      .copy(position)
      .addScaledVector(forward, -PAD_BACK_M * scale)
      .addScaledVector(side, padSide * scale)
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

  private readonly blastStart = new Vector3();
  private readonly blastEye = new Vector3();
  private readonly blastAim = new Vector3();

  /** Preserve the approach direction, then reveal the extent of a ground collapse. */
  impact(finalPosition: Vector3, size = 0, age = 0, direct?: CourseTarget | null): void {
    if (this.follow > 0) {
      this.displacement.subVectors(finalPosition, this.previousSubject);
      this.camera.position.addScaledVector(this.displacement, this.follow);
      clampAboveGround(this.camera.position, this.groundHeightAt, CAMERA_CONFIG.groundClearanceM);
      this.follow = 0;
    }
    if (size > 0) {
      const { camera, blastEye, blastStart, blastAim } = this;
      if (
        frameSignatureImpact(
          camera,
          finalPosition,
          size,
          age,
          this.groundHeightAt,
          !!this.reducedMotion?.matches,
          direct,
        )
      )
        return;
      if (age === 0) {
        blastStart.copy(camera.position);
        const ground = this.groundHeightAt(finalPosition.x, finalPosition.z);
        const focusY = Math.max(ground + size * 0.16, (ground + finalPosition.y) * 0.5);
        blastAim.copy(finalPosition).setY(focusY);
        blastEye.subVectors(blastStart, finalPosition).setY(0);
        if (blastEye.lengthSq() < 0.1) blastEye.set(0.3, 0, 1);
        const range = size * Math.max(1, 0.84 / camera.aspect);
        blastEye
          .normalize()
          .multiplyScalar(range * 1.04)
          .add(blastAim);
        blastEye.y = Math.max(finalPosition.y + range * 0.38, focusY + range * 0.63);
        clampAboveGround(blastEye, this.groundHeightAt, CAMERA_CONFIG.groundClearanceM);
      }
      // Get clear of the expanding core immediately on large impacts, then
      // follow the smoke upward without a second abrupt camera move.
      const big = MathUtils.smoothstep(size, 30, 150);
      const blend = this.reducedMotion?.matches ? 1 : 1 - (1 - big * 0.36) * Math.exp(-age * 5.8);
      camera.position.lerpVectors(blastStart, blastEye, blend);
      camera.up.copy(UP);
      this.aim.lerpVectors(finalPosition, blastAim, blend);
      const rise = this.reducedMotion?.matches ? 0.85 : MathUtils.smoothstep(age, 0.18, 2.6);
      this.aim.y += size * (0.2 + big * 0.154) * rise;
      // Widen the final composition to keep the foot and crown in shot.
      // Portrait already has extra clearance for horizontal spread.
      const widen = Math.min(1, camera.aspect) * (0.11 + 0.17 * big) * rise;
      camera.position.addScaledVector(this.lead.subVectors(camera.position, this.aim), widen);
      clampAboveGround(camera.position, this.groundHeightAt, CAMERA_CONFIG.groundClearanceM);
      camera.lookAt(this.aim);
      return;
    }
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
