/** Fixed-step arcade movement, independent of the sandbox and presentation. Spec: arc-run.md. */
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, DEG2RAD, lerp, type ControlState, type Pose } from '@/core';
import { controlStage, fuelSeconds, MACH_ONE, MAX_LEVEL, speedLimit } from '@/config/progression';
import { hasMachShield, MAX_GAME_LOAD, structureLimit, type Career } from '@/config/career';
import { ARC, holdsSpeed } from '@/config/arc-run';
import { TOMAHAWK as sandbox } from '@/config/missiles';
import { turnRateCapRadPerS, rollRateCapRadPerS, smoothstep } from './flight';
import type { WorldQuery } from './world/types';
import type { CourseTarget } from '@/config/target-course';
import { courseHit } from './world/target-course';

type Pad = { x: number; z: number; heightM: number };
type Phase = 'prelaunch' | 'cruise' | 'coast' | 'crashed';
type Result = 'ground' | 'water' | 'outOfBounds' | 'shockwave';
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Same eased stick response as Play, with a per-upgrade ceiling. */
function command(previous: number, axis: number, limit: number, blend: number) {
  return clamp(lerp(previous, clamp(axis, -1, 1) * limit, blend), -limit, limit);
}

export class ArcRun {
  readonly position = new Vector3();
  readonly orientation = new Quaternion();
  readonly velocity = new Vector3();
  readonly steering = { pitch: 0, yaw: 0, roll: 0 };
  private readonly withoutSteering = new Vector3();
  private readonly pitchShare: number;
  private readonly yawShare: number;
  private readonly rollShare: number;
  private meter = 1;
  private pitchCommand = 0;
  private yawCommand = 0;
  private rollCommand = 0;
  private heading: number;
  private readonly axis = new Vector3();
  private readonly delta = new Quaternion();
  private readonly rotation = new Euler(0, 0, 0, 'YXZ');
  private readonly prior = new Vector3();
  private readonly modelRotation = new Quaternion();
  private readonly priorRotation = new Quaternion();
  private readonly priorVelocity = new Vector3();
  private priorAge = 0;
  private readonly frame = {
    position: new Vector3(),
    orientation: new Quaternion(),
    velocity: new Vector3(),
    ageS: 0,
  };
  crossedMach = false;
  private readonly response: number;
  private readonly wing: boolean;
  private readonly pace: number;
  private readonly capacity: number;
  private elapsed = 0;
  private spent = 0;
  private overTime = 0;
  private breakTime?: number;
  private glideTime = 0;
  private partialEntry?: number;
  private horizontalEntry?: number;
  private ground: number;
  phase: Phase = 'prelaunch';
  angle: number = ARC.startAngle;
  throttle = 1;
  cause: Result = 'ground';
  hit: CourseTarget | null = null;

  constructor(
    private readonly world: WorldQuery & { readonly targets?: readonly CourseTarget[] },
    private readonly pad: Pad,
    readonly levels: Career['levels'],
    angle: number,
    start: Pose,
    readonly unlimitedFuel = false,
  ) {
    this.ground = pad.heightM;
    this.position.copy(start.position);
    this.prior.copy(this.position);
    this.heading = this.rotation.setFromQuaternion(start.orientation).y;
    this.pace = speedLimit(levels.propulsion);
    this.response = lerp(0.85, 0.22, levels.propulsion / MAX_LEVEL);
    this.capacity = fuelSeconds(levels.fuel);
    const stage = controlStage(levels.controls);
    this.wing = stage === 3;
    const progress = levels.controls / MAX_LEVEL;
    this.pitchShare = stage === 0 ? ARC.starterPitch : lerp(0.64, 1, progress);
    this.yawShare = stage < 2 ? ARC.starterYaw : lerp(0.58, 1, progress);
    this.rollShare = stage < 2 ? ARC.starterRoll : lerp(0.58, 1, progress);
    this.aim(Number.isFinite(angle) ? angle : ARC.startAngle);
  }

  aim(angle: number) {
    if (this.phase !== 'prelaunch' || !Number.isFinite(angle)) return;
    this.angle = clamp(Math.round(angle), 0, ARC.maxAngle);
    const tilt = this.angle * DEG2RAD;
    this.orientation.setFromEuler(this.rotation.set(-tilt, this.heading, 0));
    this.modelRotation.copy(this.orientation);
    this.priorRotation.copy(this.orientation);
  }
  get ageS() {
    return this.elapsed;
  }
  /** Read-only replay source without mutating the interpolated frame. */
  get visualOrientation() {
    return this.modelRotation;
  }
  get fuelFraction() {
    return Math.max(0, 1 - this.spent / this.capacity);
  }
  get distance() {
    return Math.hypot(this.position.x - this.pad.x, this.position.z - this.pad.z);
  }
  get altitudeM() {
    return Math.max(0, this.position.y - this.ground);
  }
  get engineOn() {
    return this.phase === 'cruise' && this.throttle > 0;
  }
  get damaged() {
    return this.breakTime !== undefined;
  }
  get damageAgeS() {
    return this.breakTime === undefined ? undefined : this.elapsed - this.breakTime;
  }
  get pitchRate() {
    return this.pitchCommand;
  }
  get yawRate() {
    return this.yawCommand;
  }
  get rollRate() {
    return this.rollCommand;
  }
  get gLoad() {
    return this.engineOn ? this.meter : 1;
  }

  /** Arcade score. Neither an automatic arc nor steering that leaves the path straight earns load. */
  private turnScore(dt: number) {
    const { startsAt, fullAt, fullTurn } = ARC.load;
    const speed = this.velocity.length();
    if (speed <= startsAt || this.priorVelocity.lengthSq() === 0) return 1;
    const change = Math.min(
      this.velocity.angleTo(this.priorVelocity),
      this.velocity.angleTo(this.withoutSteering),
    );
    const pace = Math.min(1, (speed - startsAt) / (fullAt - startsAt));
    const turn = Math.min(1, change / (dt * fullTurn));
    const score = 1 + (MAX_GAME_LOAD - 1) * (pace * turn) ** 2;
    return Math.round(score * 10) / 10;
  }
  snapshot(alpha?: number) {
    if (alpha === undefined && this.elapsed > 0 && this.phase !== 'crashed') return this.frame;
    const t = alpha ?? 1;
    this.frame.position.lerpVectors(this.prior, this.position, t);
    this.frame.orientation.slerpQuaternions(this.priorRotation, this.modelRotation, t);
    this.frame.velocity.lerpVectors(this.priorVelocity, this.velocity, t);
    this.frame.ageS = lerp(this.priorAge, this.elapsed, t);
    return this.frame;
  }
  hud() {
    return {
      phase: this.damaged && this.phase !== 'crashed' ? 'damaged' : this.phase,
      throttle: this.throttle,
      fuelFraction: this.fuelFraction,
      speedMps: this.velocity.length(),
      altitudeM: this.altitudeM,
      gLoad: this.gLoad,
    };
  }

  private steer(c: ControlState, dt: number) {
    const retained = !this.damaged
      ? 1
      : this.levels.controls
        ? ARC.damage.surfaceSteering
        : ARC.damage.tipSteering;
    // Use the same reference for all charge levels, including an empty gauge.
    const speed = this.velocity.length();
    const moving = smoothstep(0, ARC.coast.inputFadeSpeed, speed);
    const cap = moving * turnRateCapRadPerS(sandbox, speed, sandbox.refMassKg);
    const rollCap = moving * rollRateCapRadPerS(sandbox, speed);
    const responseScale = this.levels.controls === 0 ? ARC.starterResponse : 1;
    const blend = ease(responseScale / sandbox.rateResponseS, dt);
    this.pitchCommand = command(this.pitchCommand, c.pitch, cap * this.pitchShare * retained, blend);
    this.yawCommand = command(this.yawCommand, c.yaw, cap * this.yawShare * retained, blend);
    this.rollCommand = command(this.rollCommand, c.roll, rollCap * this.rollShare * retained, blend);
    this.steering.pitch = cap > 0 ? this.pitchCommand / cap : 0;
    this.steering.yaw = cap > 0 ? this.yawCommand / cap : 0;
    this.steering.roll = rollCap > 0 ? this.rollCommand / rollCap : 0;
  }

  /** Spend only the available charge. Releasing power leaves the current velocity intact. */
  private useCharge(dt: number) {
    if (this.unlimitedFuel) {
      this.phase = this.throttle > 0 ? 'cruise' : 'coast';
      return this.throttle;
    }
    const cost = Math.min(this.capacity - this.spent, this.throttle * dt);
    this.spent += cost;
    // Repeated fractions of a second can otherwise leave one phantom tick of power.
    if (this.capacity - this.spent < 1e-9) this.spent = this.capacity;
    this.phase = this.spent >= this.capacity || this.throttle === 0 ? 'coast' : 'cruise';
    return cost / dt;
  }

  /** A game speed dial. Half throttle holds the current pace once clear of the pad. */
  private nextSpeed(dt: number, power: number, ignition: number) {
    const previous = this.priorVelocity.length();
    const tipLost = this.damaged && !this.levels.controls;
    const ceiling = this.pace * (tipLost ? ARC.damage.tipPace : 1);
    const drive = (power - ARC.hold) / (1 - ARC.hold);
    const depart = ARC.slowFallSpeed * Math.min(1, power / ARC.hold);
    let speed = previous;
    if (drive >= 0 || previous < depart) this.partialEntry = undefined;
    if (drive > 0 || previous < depart) {
      const target = drive > 0 ? ceiling : depart;
      const response = this.response * Math.max(drive, previous < depart ? ARC.departResponse : 0);
      speed = lerp(previous, target, ease(response * ignition, dt));
    } else if (drive < 0) {
      // Decay is continuous on release. A slow descent still needs to reach the surface.
      this.partialEntry ??= previous;
      const floor = this.partialEntry * ARC.descentFraction;
      speed = lerp(previous, floor, ease(-drive * ARC.coastResponse, dt));
    }
    if (tipLost) speed *= Math.exp(-ARC.damage.tipSlowdown * dt);
    if (this.priorVelocity.y < 0 && speed < ARC.slowFallSpeed) {
      speed = Math.min(ARC.slowFallSpeed, speed + ARC.fall * dt);
    }
    return speed;
  }

  private poweredAngle(dt: number, power: number, speed: number, ignition: number) {
    const v = this.priorVelocity;
    const horizontal = Math.hypot(v.x, v.z);
    const slope = horizontal || v.y ? Math.atan2(v.y, horizontal) : this.angle * DEG2RAD;
    const pull = lerp(ARC.fall, 6 / (1 + this.levels.fuel * 0.06), power);
    const drift = Math.max(0.045, pull / Math.max(23, speed)) * ignition;
    const arc = Math.max(-Math.PI / 2, slope - drift * dt);
    if (!this.wing || this.damaged || arc > 0) return arc;
    // Glide time is shared with coasting, so a partial throttle tick counts only once.
    const fade = Math.max(0, this.glideTime - ARC.slowFallSeconds) / ARC.slowFallFadeS;
    const target = -Math.atan2(
      ARC.slowFallSpeed * Math.max(0, 1 - power / ARC.hold),
      Math.max(1, horizontal),
    );
    const glide = lerp(Math.min(0, slope), target, ease(ARC.glideResponse, dt));
    return lerp(glide, arc, fade);
  }

  /** Coast the two map axes independently of the falling animation and vertical pace. */
  private coast(dt: number) {
    const v = this.priorVelocity;
    const wing = this.wing && !this.damaged;
    const tipLost = this.damaged && !this.levels.controls;
    const { initialSlowdown, carrySlowdown, wingSlowdown, climbSlowdown } = ARC.coast;
    const lateral = Math.hypot(v.x, v.z);
    this.horizontalEntry ??= lateral;
    const cruising =
      smoothstep(0.35, 1, lateral / Math.max(1, this.horizontalEntry)) * smoothstep(0, 100, lateral);
    const slowdown = lerp(wing ? wingSlowdown : carrySlowdown, initialSlowdown, cruising);
    const carry = Math.exp(-(slowdown + (tipLost ? ARC.damage.tipSlowdown : 0)) * dt);
    const { base, perLevel, response } = ARC.terminal;
    const pace = (base + perLevel * this.levels.propulsion) * (tipLost ? ARC.damage.tipPace : 1);
    let y = v.y > 0 ? v.y * Math.exp(-climbSlowdown * smoothstep(0, 100, v.y) * dt) : v.y;
    y = Math.max(y - ARC.fall * dt, lerp(y, -pace, ease(response, dt)));

    // Ease into the glide near the crest. A vertical drop has no forward motion to glide on.
    if (wing && y < 0) {
      const fade = smoothstep(ARC.slowFallSeconds, ARC.slowFallSeconds + ARC.slowFallFadeS, this.glideTime);
      const glide = (1 - fade) * smoothstep(0, ARC.slowFallSpeed, lateral);
      const gentle = lerp(Math.min(v.y, 0), -ARC.slowFallSpeed, ease(ARC.glideResponse, dt));
      y = lerp(y, Math.min(gentle, Math.min(0, v.y) + ARC.fall * dt), glide);
    }
    this.velocity.set(v.x * carry, y, v.z * carry);
  }

  /** World-space drift moves the forward axis without discarding the player's bank. */
  private alignForward(direction: Vector3) {
    this.axis.set(0, 0, 1).applyQuaternion(this.orientation);
    if (this.axis.dot(direction) < -1 + 1e-12) {
      // At a straight up/down reversal Three.js can choose a roll instead of a pitch.
      this.axis.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
      this.orientation.premultiply(this.delta.setFromAxisAngle(this.axis, Math.PI));
      this.axis.set(0, 0, 1).applyQuaternion(this.orientation);
    }
    this.orientation.premultiply(this.delta.setFromUnitVectors(this.axis, direction)).normalize();
  }

  /** The same local input rotation applies under power, on idle and on empty. */
  private rotateInput(dt: number) {
    this.axis.set(-this.pitchCommand, -this.yawCommand, this.rollCommand);
    const rate = this.axis.length();
    if (rate > 0) {
      this.delta.setFromAxisAngle(this.axis.divideScalar(rate), rate * dt);
      this.orientation.multiply(this.delta).normalize();
    }
  }

  private advance(dt: number, power: number) {
    this.elapsed += dt;
    const ignition = Math.min(1, this.elapsed / ARC.ignitionSeconds);
    const dx = Math.sin(this.heading),
      dz = Math.cos(this.heading);
    const v = this.velocity;
    const blend = smoothstep(0, ARC.hold, power);
    if (this.wing && !this.damaged && v.y <= 0) {
      this.glideTime = clamp(
        this.glideTime + (1 - 2 * power) * dt,
        0,
        ARC.slowFallSeconds + ARC.slowFallFadeS,
      );
    }
    if (blend < 1) {
      this.coast(dt);
    } else {
      this.horizontalEntry = undefined;
    }
    if (blend > 0) {
      const speed = this.nextSpeed(dt, power, ignition);
      const angle = this.poweredAngle(dt, power, speed, ignition);
      const stride = speed * Math.cos(angle);
      const powered = this.axis.set(stride * dx, speed * Math.sin(angle), stride * dz);
      if (blend === 1) v.copy(powered);
      else v.lerp(powered, blend);
    } else {
      this.partialEntry = undefined;
    }
    this.withoutSteering.copy(v);
    const pace = v.length();
    if (pace > 0) this.alignForward(v.divideScalar(pace));
    this.rotateInput(dt);
    v.set(0, 0, 1).applyQuaternion(this.orientation);

    // Keep the powered climb limit, but let a coasting player leave vertical on either side.
    const along = dx * v.x + dz * v.z;
    if (blend === 1 && along < 0) {
      v.set(v.x - along * dx, v.y, v.z - along * dz).normalize();
      this.alignForward(v);
    }
    if (Math.hypot(v.x, v.z) > 1e-8) this.heading = Math.atan2(v.x, v.z);
    v.multiplyScalar(pace);
    this.meter = this.engineOn ? this.turnScore(dt) : 1;
    this.position.addScaledVector(v, dt);
    return pace;
  }

  /** Only the terminal tick needs to locate the crossing within the segment. */
  private contact() {
    let lo = 0;
    let hi = 1;
    const p = this.position;
    const a = this.prior;
    const sea = this.world.seaLevel;
    for (let i = 0; i < 10; i++) {
      const t = (lo + hi) / 2;
      const height = this.world.groundHeightAt(lerp(a.x, p.x, t), lerp(a.z, p.z, t));
      if (lerp(a.y, p.y, t) > Math.max(height, sea)) lo = t;
      else hi = t;
    }
    p.lerp(a, 1 - hi);
    const height = this.world.groundHeightAt(p.x, p.z);
    this.ground = Math.max(height, sea);
    p.y = this.ground;
    return this.finish(height <= sea ? 'water' : 'ground');
  }

  private finish(cause: Result) {
    this.cause = cause;
    this.phase = 'crashed';
    this.rememberPose();
    return 'finished' as const;
  }

  /** Follow the current path without feeding animation lag back into the game controls. */
  private updateModelRotation(dt: number) {
    const { follow, maxRotation } = ARC.coast;
    const stage = this.damaged ? 0 : controlStage(this.levels.controls);
    const angle = this.modelRotation.angleTo(this.orientation);
    const step = this.engineOn
      ? 2 * maxRotation * dt
      : Math.min(angle * ease(follow[stage], dt), maxRotation * dt);
    if (angle <= Math.max(step, 1e-7)) this.modelRotation.copy(this.orientation);
    else this.modelRotation.slerp(this.orientation, step / angle);
  }

  private rememberPose() {
    this.prior.copy(this.position);
    this.priorRotation.copy(this.modelRotation);
    this.priorVelocity.copy(this.velocity);
    this.priorAge = this.elapsed;
  }

  step(c: ControlState, dt: number): 'launched' | 'finished' | undefined {
    if (this.phase === 'crashed' || dt <= 0) return;
    this.throttle = clamp(c.throttle, 0, 1);
    if (this.phase === 'prelaunch') {
      if (!c.launch || this.throttle <= 0) return;
      this.phase = 'cruise';
      return 'launched';
    }
    this.rememberPose();
    this.steer(c, dt);
    const power = this.useCharge(dt);
    const speed = this.advance(dt, holdsSpeed(power) ? ARC.hold : power);
    this.updateModelRotation(dt);
    if (this.world.targets?.length) {
      const hit = courseHit(this.world.targets, this.prior, this.position, this.priorAge, this.elapsed);
      if (hit) {
        this.position.lerp(this.prior, 1 - hit.at);
        this.ground = this.world.groundHeightAt(this.position.x, this.position.z);
        // A moving prop can be on a different hillside from its initial position.
        this.hit = hit.target.route ? { ...hit.target, y: this.ground } : hit.target;
        return this.finish('ground');
      }
    }
    const { x, y, z } = this.position;
    const terrain = this.world.groundHeightAt(x, z);
    this.ground = Math.max(terrain, this.world.seaLevel);
    if (y <= this.ground) return this.contact();
    if (Math.max(Math.abs(x), Math.abs(z)) >= this.world.halfExtent) return this.finish('outOfBounds');
    if (!this.crossedMach && speed >= MACH_ONE) {
      this.crossedMach = true;
      if (!hasMachShield(this.levels.structure)) return this.finish('shockwave');
    }
    if (!this.damaged) {
      this.overTime = this.gLoad > structureLimit(this.levels.structure) ? this.overTime + dt : 0;
      if (this.overTime >= ARC.overloadSeconds) {
        this.breakTime = this.elapsed;
      }
    }
  }
}
