/** Fixed-step arcade movement, independent of the sandbox and presentation. Spec: arc-run.md. */
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, DEG2RAD, lerp, type ControlState, type Pose } from '@/core';
import { MAX_GAME_LOAD, structureLimit, type Career } from '@/config/career';
import { ARC } from '@/config/arc-run';
import { TOMAHAWK as sandbox } from '@/config/missiles';
import { turnRateCapRadPerS, rollRateCapRadPerS, massKg } from './flight';
import type { WorldQuery } from './world/types';

type Pad = { x: number; z: number; heightM: number };
type Phase = 'prelaunch' | 'cruise' | 'coast' | 'crashed';
type Result = 'ground' | 'water' | 'outOfBounds';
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
  private roll = 0;
  private readonly rotation = new Euler(0, 0, 0, 'YXZ');
  private readonly prior = new Vector3();
  private readonly priorRotation = new Quaternion();
  private readonly priorVelocity = new Vector3();
  private priorAge = 0;
  private readonly frame = {
    position: new Vector3(),
    orientation: new Quaternion(),
    velocity: new Vector3(),
    ageS: 0,
  };
  private startStride = 0;
  private startRise = 0;
  private readonly pace: number;
  private readonly capacity: number;
  private elapsed = 0;
  private spent = 0;
  private overTime = 0;
  private breakTime?: number;
  private gliding = false;
  private glideTime = 0;
  private ground: number;
  phase: Phase = 'prelaunch';
  angle: number = ARC.startAngle;
  throttle = 1;
  cause: Result = 'ground';

  constructor(
    private readonly world: WorldQuery,
    private readonly pad: Pad,
    readonly levels: Career['levels'],
    angle: number,
    start: Pose,
  ) {
    this.ground = pad.heightM;
    this.position.copy(start.position);
    this.prior.copy(this.position);
    this.heading = this.rotation.setFromQuaternion(start.orientation).y;
    this.pace = ARC.pace * (ARC.speeds[levels.propulsion] ?? 1);
    this.capacity = ARC.tankSeconds * (levels.fuel + 1);
    this.pitchShare = ARC.pitchShare[levels.controls] ?? ARC.pitchShare[0];
    this.yawShare = levels.controls >= 2 ? 1 : ARC.starterYaw;
    this.rollShare = levels.controls >= 2 ? 1 : ARC.starterRoll;
    this.aim(Number.isFinite(angle) ? angle : ARC.startAngle);
  }

  aim(angle: number) {
    if (this.phase !== 'prelaunch' || !Number.isFinite(angle)) return;
    this.angle = clamp(Math.round(angle), 0, ARC.maxAngle);
    const tilt = this.angle * DEG2RAD;
    this.orientation.setFromEuler(this.rotation.set(-tilt, this.heading, 0));
    this.priorRotation.copy(this.orientation);
    this.startStride = Math.cos(tilt);
    this.startRise = Math.sin(tilt);
  }
  get ageS() {
    return this.elapsed;
  }
  get fuelFraction() {
    return Math.max(0, 1 - this.spent / this.capacity);
  }
  get distance() {
    return Math.hypot(this.position.x - this.pad.x, this.position.z - this.pad.z);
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
    this.frame.orientation.slerpQuaternions(this.priorRotation, this.orientation, t);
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
      altitudeM: Math.max(0, this.position.y - this.ground),
      gLoad: this.gLoad,
    };
  }

  private steer(c: ControlState, dt: number) {
    const retained = !this.damaged
      ? 1
      : this.levels.controls
        ? ARC.damage.surfaceSteering
        : ARC.damage.tipSteering;
    // Reuse Play's input ceiling and response at the same game speed and tank percentage.
    const speed = this.velocity.length();
    const cap = turnRateCapRadPerS(sandbox, speed, massKg(sandbox, sandbox.fuelMaxKg * this.fuelFraction));
    const rollCap = rollRateCapRadPerS(sandbox, speed);
    const blend = ease(1 / sandbox.rateResponseS, dt);
    this.pitchCommand = command(this.pitchCommand, c.pitch, cap * this.pitchShare * retained, blend);
    this.yawCommand = command(this.yawCommand, c.yaw, cap * this.yawShare * retained, blend);
    this.rollCommand = command(this.rollCommand, c.roll, rollCap * this.rollShare * retained, blend);
    this.steering.pitch = cap > 0 ? this.pitchCommand / cap : 0;
    this.steering.yaw = cap > 0 ? this.yawCommand / cap : 0;
    this.steering.roll = rollCap > 0 ? this.rollCommand / rollCap : 0;
  }

  private applyPitch(dt: number, power: number) {
    if (!this.pitchCommand || !power) return;
    const v = this.velocity;
    const horizontal = Math.hypot(v.x, v.z);
    if (horizontal < 1e-8) return;
    const slope = Math.atan2(v.y, horizontal);
    const turn = clamp(slope + this.pitchCommand * dt * power, -Math.PI / 2, Math.PI / 2) - slope;
    const sin = Math.sin(turn);
    const cos = Math.cos(turn);
    const scale = Math.max(0, cos - (v.y / horizontal) * sin);
    v.set(v.x * scale, v.y * cos + horizontal * sin, v.z * scale);
  }

  /** Spend only the available charge. Releasing power leaves the current velocity intact. */
  private useCharge(dt: number) {
    const cost = Math.min(this.capacity - this.spent, this.throttle * dt);
    this.spent += cost;
    // Repeated fractions of a second can otherwise leave one phantom tick of power.
    if (this.capacity - this.spent < 1e-9) this.spent = this.capacity;
    this.phase = this.spent >= this.capacity || this.throttle === 0 ? 'coast' : 'cruise';
    return cost / dt;
  }

  private advance(dt: number, power: number) {
    const grade = this.levels.controls;
    const lostTip = this.damaged && grade === 0;
    const v = this.velocity;
    const next = this.elapsed + dt;
    const progress = Math.min(1, next / ARC.jumpSeconds);
    const change = progress - Math.min(1, this.elapsed / ARC.jumpSeconds);
    this.elapsed = next;
    // Spread the game's opening push over several frames instead of teleporting to full speed.
    const push = this.pace * change * power;
    v.y += this.startRise * push;
    const priorY = v.y;
    const weight = lerp(ARC.fall, ARC.fall / (1 + this.levels.fuel), power);
    // The level-three bonus changes the descent, never the initial climb.
    if (grade === 3 && !this.damaged && v.y <= weight * progress * dt) this.gliding = true;
    if (this.gliding) {
      // A long fall gradually returns to an arc. A brief tap of power cannot reset the bonus.
      this.glideTime = clamp(
        this.glideTime + (1 - 2 * power) * dt,
        0,
        ARC.slowFallSeconds + ARC.slowFallFadeS,
      );
      const fade = (Math.max(0, this.glideTime - ARC.slowFallSeconds) / ARC.slowFallFadeS) * (1 - power);
      const targetY = -ARC.slowFallSpeed * (1 - power);
      v.y = lerp(v.y, targetY, ease(ARC.glideResponse * (1 - fade), dt)) - ARC.fall * 0.5 * fade * dt;
    } else {
      v.y -= weight * (power > 0 ? progress : 1) * dt;
    }
    if (power > 0) {
      // A turn changes the player's heading. Releasing the stick leaves that heading in place.
      const pace = Math.hypot(v.x, v.z) + this.startStride * push;
      const stride = this.gliding ? 1 : this.startStride;
      const target = this.pace * stride * power * progress * (lostTip ? ARC.damage.tipPace : 1);
      const speed = lerp(pace, target, ease(ARC.paceResponse * power, dt));
      // Compare with this same tick's automatic movement, including any glide correction.
      this.withoutSteering.set(speed * Math.sin(this.heading), v.y, speed * Math.cos(this.heading));
      this.heading -= this.yawCommand * dt * power;
      v.x = speed * Math.sin(this.heading);
      v.z = speed * Math.cos(this.heading);
      this.applyPitch(dt, power);
    }
    this.roll += this.rollCommand * dt;
    if (lostTip) v.multiplyScalar(Math.exp(-ARC.damage.tipSlowdown * dt));
    this.meter = this.engineOn ? this.turnScore(dt) : 1;
    this.position.addScaledVector(v, dt);
    // Integrate the curved coast using the average vertical speed over this tick.
    if (power === 0) this.position.y += 0.5 * (priorY - v.y) * dt;

    const slope = Math.atan2(v.y, Math.hypot(v.x, v.z));
    this.orientation.setFromEuler(this.rotation.set(-slope, this.heading, this.roll));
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

  private rememberPose() {
    this.prior.copy(this.position);
    this.priorRotation.copy(this.orientation);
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
    this.advance(dt, this.useCharge(dt));
    const { x, y, z } = this.position;
    const terrain = this.world.groundHeightAt(x, z);
    this.ground = Math.max(terrain, this.world.seaLevel);
    if (y <= this.ground) return this.contact();
    if (Math.max(Math.abs(x), Math.abs(z)) >= this.world.halfExtent) return this.finish('outOfBounds');
    if (!this.damaged) {
      this.overTime = this.gLoad > structureLimit(this.levels.structure) ? this.overTime + dt : 0;
      if (this.overTime >= ARC.overloadSeconds) {
        this.breakTime = this.elapsed;
        this.gliding = false;
      }
    }
  }
}
