/** Fixed-step arcade movement, independent of the sandbox and presentation. Spec: arc-run.md. */
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, DEG2RAD, lerp, type ControlState, type Pose } from '@/core';
import {
  controlStage,
  fuelCapacity,
  MACH_ONE,
  MAX_LEVEL,
  speedLimit,
  travelScaleFor,
} from '@/config/progression';
import { hasMachShield, MAX_GAME_LOAD, structureLimit, type Career } from '@/config/career';
import { ARC, boostFactor, holdsSpeed } from '@/config/arc-run';
import { droneAirframe, type DroneAirframe } from '@/config/drone-airframes';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { TOMAHAWK as sandbox } from '@/config/missiles';
import { turnRateCapRadPerS, rollRateCapRadPerS, massKg, smoothstep } from './flight';
import { INTERCEPT_SECONDS, insideShield, inZone, type Finale } from '@/config/finale';
import type { WorldQuery } from './world/types';
import type { CourseTarget } from '@/config/target-course';
import type { DamageMap } from './world/building-damage';
import { createStructureContact } from './world/structure-contact';
import { courseHit, courseSplash } from './world/target-course';
import { createBaseDefence } from './base-defence';

type Pad = { x: number; z: number; heightM: number };
type Phase = 'prelaunch' | 'cruise' | 'coast' | 'crashed';
type Result = 'ground' | 'water' | 'outOfBounds' | 'shockwave' | 'shield' | 'defence';
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Same eased stick response as Play, with a per-upgrade ceiling. */
function command(previous: number, axis: number, limit: number, blend: number) {
  return clamp(lerp(previous, clamp(axis, -1, 1) * limit, blend), -limit, limit);
}

export class ArcRun {
  readonly defence: ReturnType<typeof createBaseDefence>;
  private readonly defenceStick = { pitch: 0, yaw: 0 };
  readonly position = new Vector3();
  readonly orientation = new Quaternion();
  readonly velocity = new Vector3();
  readonly steering = { pitch: 0, yaw: 0, roll: 0 };
  private readonly withoutSteering = new Vector3();
  private readonly pitchShare: number;
  private readonly yawShare: number;
  private readonly rollShare: number;
  private meter = 1;
  private intactTurnRate = 0;
  private lean = 0;
  private priorLean = 0;
  private pitchCommand = 0;
  private yawCommand = 0;
  private rollCommand = 0;
  private heading: number;
  private readonly axis = new Vector3();
  private readonly delta = new Quaternion();
  private readonly rotation = new Euler(0, 0, 0, 'YXZ');
  private readonly prior = new Vector3();
  private readonly priorRotation = new Quaternion();
  private readonly priorVelocity = new Vector3();
  private readonly priorWorldVelocity = new Vector3();
  private readonly profile: number;
  private readonly airframe?: DroneAirframe;
  private travelScale: number;
  private travelAge = 0;
  private releasedAt = Infinity;
  private get released() {
    return this.releasedAt !== Infinity;
  }
  get payloadAgeS() {
    return this.released ? this.elapsed - this.releasedAt : undefined;
  }
  private priorAge = 0;
  private readonly frame = {
    position: new Vector3(),
    orientation: new Quaternion(),
    velocity: new Vector3(),
    ageS: 0,
  };
  crossedMach = false;
  private readonly response: number;
  private readonly coastDrag: number;
  private readonly wing: boolean;
  private readonly glideSeconds: number;
  private readonly pace: number;
  private readonly capacity: number;
  private elapsed = 0;
  private spent = 0;
  private overTime = 0;
  private breakTime?: number;
  private glideTime = 0;
  private fallTime = 0;
  private glideAge = 0;
  private coastEntry?: number;
  private ground: number;
  private readonly structure: ReturnType<typeof createStructureContact>;
  phase: Phase = 'prelaunch';
  angle: number = ARC.startAngle;
  throttle = 1;
  cause: Result = 'ground';
  hit: CourseTarget | null = null;
  directHit = false;
  terrainContact = false;
  interceptProgress = 0;
  get nuclear() {
    return this.world.nuclear ?? false;
  }
  get intercepted() {
    return this.cause === 'shield';
  }
  get finale() {
    return this.world.finale;
  }
  get wonFinale() {
    return !!this.finale?.armed && this.hit === this.finale.base;
  }

  constructor(
    private readonly world: WorldQuery & {
      readonly targets?: readonly CourseTarget[];
      readonly defendedSite?: CourseTarget;
      readonly finale?: Finale;
      readonly nuclear?: boolean;
      readonly rangeLimit?: number;
      readonly damage?: DamageMap;
      readonly wrecks?: readonly CourseTarget[];
    },
    private readonly pad: Pad,
    readonly levels: Career['levels'],
    angle: number,
    start: Pose,
    readonly unlimitedFuel = false,
    readonly vehicle = 0,
    readonly drone = false,
  ) {
    this.profile = drone ? Math.min(vehicle, 4) : vehicle;
    this.airframe = drone ? droneAirframe(vehicle) : undefined;
    this.travelScale = travelScaleFor(drone, vehicle);
    this.ground = pad.heightM;
    this.defence = createBaseDefence(world.defendedSite);
    this.structure = createStructureContact(world);
    this.position.copy(start.position);
    if (this.airframe && this.airframe.departure !== 'rail') {
      this.position.y = pad.heightM + ENVIRONMENT_CONFIG.launchPad.markerLiftM + this.airframe.groundHeight;
    }
    this.prior.copy(this.position);
    this.heading = drone ? Math.PI : this.rotation.setFromQuaternion(start.orientation).y;
    this.pace = speedLimit(levels.propulsion);
    this.response =
      lerp(0.85, 0.22, levels.propulsion / MAX_LEVEL) * (ARC.responseByVehicle[this.profile] ?? 1);
    // Grow drag with earned speed. Staged hulls retain two extra levels of carry.
    const dragStart = vehicle === 2 ? 16 : 18;
    this.coastDrag = vehicle < 2 ? 0 : ARC.coastDragPerLevel * Math.max(0, levels.propulsion - dragStart);
    this.capacity = fuelCapacity(levels.fuel, vehicle, drone);
    const stage = controlStage(levels.controls);
    this.wing = vehicle >= 1 || stage === 3;
    this.glideSeconds = ARC.slowFallSeconds - (stage === 3 ? 0 : 1);
    const progress = levels.controls / MAX_LEVEL;
    this.pitchShare = stage === 0 ? ARC.starterPitch : lerp(0.64, 1, progress);
    const tuningPairs = Math.floor(levels.controls / 2);
    this.yawShare = stage < 2 ? ARC.starterYaw + 0.035 * tuningPairs : lerp(0.58, 1, progress);
    this.rollShare = stage < 2 ? ARC.starterRoll + 0.04 * tuningPairs : lerp(0.58, 1, progress);
    this.aim(Number.isFinite(angle) ? angle : ARC.startAngle);
  }

  aim(angle: number) {
    if (this.phase !== 'prelaunch' || !Number.isFinite(angle)) return;
    this.angle = clamp(Math.round(angle), 0, ARC.maxAngle);
    const tilt = this.airframe && this.airframe.departure !== 'rail' ? 0 : this.angle * DEG2RAD;
    this.orientation.setFromEuler(this.rotation.set(-tilt, this.heading, 0));
    this.priorRotation.copy(this.orientation);
  }
  get ageS() {
    return this.elapsed;
  }
  get payloadReleased() {
    return this.released;
  }
  get canReleasePayload() {
    return (
      !!this.airframe &&
      this.vehicle === 2 &&
      !this.released &&
      this.elapsed > this.airframe.rollSeconds + 1e-9 &&
      (this.phase === 'cruise' || this.phase === 'coast')
    );
  }
  releasePayload(): boolean {
    if (!this.canReleasePayload) return false;
    this.releasedAt = this.elapsed;
    return true;
  }
  /** Read-only replay source without mutating the interpolated frame. */
  get visualOrientation() {
    return this.orientation;
  }
  get fuelFraction() {
    return Math.max(0, 1 - this.spent / this.capacity);
  }
  get distance() {
    return Math.min(
      this.world.rangeLimit ?? Infinity,
      Math.hypot(this.position.x - this.pad.x, this.position.z - this.pad.z),
    );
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
    const { startsAt, fullAt, fullTurnFraction } = ARC.load;
    const speed = this.velocity.length();
    if (speed <= startsAt || !this.intactTurnRate || this.priorVelocity.lengthSq() === 0) return 1;
    const change = Math.min(
      this.velocity.angleTo(this.priorVelocity),
      this.velocity.angleTo(this.withoutSteering),
    );
    const pace = Math.min(1, (speed - startsAt) / (fullAt - startsAt));
    const turn = Math.min(1, change / (dt * this.intactTurnRate * fullTurnFraction));
    const score = 1 + (MAX_GAME_LOAD - 1) * (pace * turn) ** 2;
    return Math.round(score * 10) / 10;
  }
  snapshot(alpha?: number) {
    if (alpha === undefined && this.elapsed > 0 && this.phase !== 'crashed') return this.frame;
    const t = alpha ?? 1;
    this.frame.position.lerpVectors(this.prior, this.position, t);
    this.frame.orientation.slerpQuaternions(this.priorRotation, this.orientation, t);
    if (this.airframe && (this.lean || this.priorLean)) {
      this.axis.set(0, 0, 1);
      this.frame.orientation.multiply(
        this.delta.setFromAxisAngle(this.axis, lerp(this.priorLean, this.lean, t)),
      );
    }
    this.frame.velocity.lerpVectors(this.priorWorldVelocity, this.velocity, t);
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

  /** Resolve the level chase view's cursor axes into local axes, even after a roll. */
  horizonControls(c: ControlState): ControlState {
    // Heading is retained at vertical, where projecting world up would degenerate.
    const side = this.axis
      .set(Math.cos(this.heading), 0, -Math.sin(this.heading))
      .applyQuaternion(this.delta.copy(this.orientation).invert());
    // Rotate angular rates before converting back to the unequal local stick ranges.
    const pitch = c.pitch * side.x - (c.yaw * side.y * this.yawShare) / this.pitchShare;
    const yaw = c.yaw * side.x + (c.pitch * side.y * this.pitchShare) / this.yawShare;
    const scale = Math.max(1, Math.abs(pitch), Math.abs(yaw));
    return { ...c, pitch: pitch / scale, yaw: yaw / scale };
  }

  private steer(c: ControlState, dt: number) {
    const retained = !this.damaged
      ? 1
      : this.levels.controls
        ? ARC.damage.surfaceSteering
        : ARC.damage.tipSteering;
    // A virtual stick has more travel once the vehicle is moving. Release is quicker than a reversal.
    const speed = this.priorVelocity.length();
    const handling = this.airframe?.handling ?? [1, 1.14, 0.91, 0.97, 0.86][this.profile] ?? 1;
    const authority = smoothstep(0, 22, speed);
    const base = turnRateCapRadPerS(sandbox, speed, massKg(sandbox, sandbox.fuelMaxKg));
    const slowCap = Math.max(base, authority * (0.94 - 0.51 * smoothstep(50, 840, speed)));
    const fast = smoothstep(ARC.load.startsAt, ARC.load.fullAt, speed);
    const cap = lerp(slowCap, ARC.fastSteering.turnRate, fast) * handling;
    // Keep moderate turns below the warning even as steering authority increases.
    this.intactTurnRate = cap * Math.max(this.pitchShare, this.yawShare);
    const rollCap = Math.max(rollRateCapRadPerS(sandbox, speed), authority * 2.2);
    const responseScale = this.levels.controls === 0 ? ARC.starterResponse : 1;
    const blend = ease(responseScale * handling * lerp(15, ARC.fastSteering.response, fast), dt);
    const release = ease(lerp(24, ARC.fastSteering.release, fast), dt);
    this.pitchCommand = command(
      this.pitchCommand,
      c.pitch,
      cap * this.pitchShare * retained,
      c.pitch === 0 ? release : blend,
    );
    this.yawCommand = command(
      this.yawCommand,
      c.yaw,
      cap * this.yawShare * retained,
      c.yaw === 0 ? release : blend,
    );
    this.rollCommand = command(
      this.rollCommand,
      c.roll,
      rollCap * this.rollShare * retained,
      ease(c.roll === 0 ? 18 : responseScale * handling * 8, dt),
    );
    this.steering.pitch = cap > 0 ? this.pitchCommand / cap : 0;
    this.steering.yaw = cap > 0 ? this.yawCommand / cap : 0;
    // Score the hold against available travel, even when damage limits the actual turn.
    if (this.defence.target) {
      this.defenceStick.pitch = this.steering.pitch / (this.pitchShare * retained);
      this.defenceStick.yaw = this.steering.yaw / (this.yawShare * retained);
    }
    this.steering.roll = rollCap > 0 ? this.rollCommand / rollCap : 0;
  }

  /** Spend only the available charge. Releasing power leaves the current velocity intact. */
  private useCharge(dt: number) {
    if (this.unlimitedFuel) {
      this.phase = this.throttle > 0 ? 'cruise' : 'coast';
      return this.throttle;
    }
    // Finite campaign fuel also has a course budget. Taper the usable
    // reserve over the approach, leaving the last stretch for coasting.
    if (this.world.rangeLimit && this.throttle > 0) {
      const remaining = this.world.rangeLimit - this.distance;
      const reserve = clamp((remaining - 500) / 5000, 0, 1);
      this.spent = Math.max(this.spent, this.capacity * (1 - reserve));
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
    const boost = this.drone ? 1 : boostFactor(this.vehicle, this.elapsed);
    const overspeed = boost === 1 ? 1 : boost === 2 ? 1.65 : 1.8;
    const ceiling = this.pace * (tipLost ? ARC.damage.tipPace : overspeed);
    const drive = (power - ARC.hold) / (1 - ARC.hold);
    const depart = ARC.slowFallSpeed * Math.min(1, power / ARC.hold);
    let speed = previous;
    if (drive >= 0 || previous < depart) this.coastEntry = undefined;
    if (previous > ceiling && drive >= 0 && !tipLost) {
      speed = lerp(previous, ceiling, ease(0.8 - 0.3 * drive, dt));
    } else if (drive > 0 || previous < depart) {
      const target = drive > 0 ? ceiling : depart;
      // Compensate for the higher target so launch acceleration scales just once.
      const response =
        this.response * Math.max((drive * boost) / overspeed, previous < depart ? ARC.departResponse : 0);
      speed = lerp(previous, target, ease(response * ignition, dt));
    } else if (drive < 0) {
      // Decay is continuous on release. A slow descent still needs to reach the surface.
      this.coastEntry ??= previous;
      const floor = this.coastEntry * (this.vehicle >= 2 ? ARC.upgradedDescentFraction : ARC.descentFraction);
      speed = lerp(previous, floor, ease(-drive * ARC.coastResponse, dt));
    }
    if (tipLost) speed *= Math.exp(-ARC.damage.tipSlowdown * dt);
    if (this.priorVelocity.y < 0 && speed < ARC.slowFallSpeed) {
      speed = Math.min(ARC.slowFallSpeed, speed + ARC.fall * dt);
    }
    return speed;
  }

  private coastAngle(dt: number, power: number, speed: number, ignition: number) {
    const v = this.priorVelocity;
    const horizontal = Math.hypot(v.x, v.z);
    const slope = horizontal || v.y ? Math.atan2(v.y, horizontal) : this.angle * DEG2RAD;
    const pull = lerp(ARC.fall, 6 / (1 + this.levels.fuel * 0.06), power);
    const drift =
      Math.max(0.002, pull / Math.max(23, speed)) *
      (power ? ignition * (1 - 0.68 * smoothstep(65, 430, speed)) : 1);
    const arc = Math.max(-Math.PI / 2, slope - drift * dt);
    if (!this.wing || this.damaged || arc > 0) return arc;
    // Keep a climb on a power cut. Only blend into the wing bonus once past the crest.
    this.glideTime = clamp(this.glideTime + (1 - 2 * power) * dt, 0, this.glideSeconds + ARC.slowFallFadeS);
    const fade = Math.max(0, this.glideTime - this.glideSeconds) / ARC.slowFallFadeS;
    const target = -Math.atan2(
      ARC.slowFallSpeed * Math.max(0, 1 - power / ARC.hold),
      Math.max(1, horizontal),
    );
    const glide = lerp(Math.min(0, slope), target, ease(ARC.glideResponse, dt));
    return lerp(glide, arc, fade);
  }

  /** A long fall forgets the cutoff speed. Keep the opening coast and wing glide intact. */
  private settleDescent(dt: number, power: number) {
    const v = this.priorVelocity;
    const gliding = this.wing && !this.damaged && this.glideTime < this.glideSeconds + ARC.slowFallFadeS;
    this.fallTime = !power && v.y < 0 && !gliding ? this.fallTime + dt : 0;
    const { base, perLevel, coastS, blendS, response } = ARC.terminal;
    if (this.fallTime <= coastS) return;

    this.coastEntry = undefined;
    const t = Math.min(1, (this.fallTime - coastS) / blendS);
    const blend = t * t * (3 - 2 * t);
    const k = ease(response, dt);
    const speed = base + perLevel * this.levels.propulsion;
    const target = this.damaged && !this.levels.controls ? speed * ARC.damage.tipPace : speed;
    const down = Math.max(v.y - ARC.fall * dt, lerp(v.y, -target, k));
    const next = this.velocity;
    // Carry survives terminal descent. Friction gradually reduces lateral speed.
    const carry = Math.exp(-dt * (this.wing && !this.damaged ? 0.007 : 0.016));
    next.x = lerp(next.x, v.x * carry, blend);
    next.y = lerp(next.y, down, blend);
    next.z = lerp(next.z, v.z * carry, blend);
  }

  /** World-space drift moves the forward axis without discarding the player's bank. */
  private alignForward(direction: Vector3) {
    this.axis.set(0, 0, 1).applyQuaternion(this.orientation);
    this.orientation.premultiply(this.delta.setFromUnitVectors(this.axis, direction)).normalize();
  }

  /** Rotate about the banked local axes. Propulsion changes speed, never control input. */
  private rotateInput(dt: number) {
    this.axis.set(-this.pitchCommand, -this.yawCommand, this.rollCommand);
    const rate = this.axis.length();
    if (rate > 0) {
      this.delta.setFromAxisAngle(this.axis.divideScalar(rate), rate * dt);
      this.orientation.multiply(this.delta).normalize();
    }
  }

  /** Follow the launch surface until rotation. Position, HUD and replay share one velocity. */
  private depart(frame: DroneAirframe, dt: number) {
    const { rollSeconds, rotationSeconds, departure, length } = frame;
    const rotation = smoothstep(rollSeconds, rollSeconds + rotationSeconds, this.elapsed);
    const tilt = this.angle * DEG2RAD * rotation;
    this.orientation.setFromEuler(this.rotation.set(-tilt, this.heading, 0));
    const roll = smoothstep(0, rollSeconds, this.elapsed);
    const cruise = this.pace * this.travelScale;
    const v = this.velocity;
    if (departure === 'pad') {
      const forward = rotation * cruise * 0.06;
      v.set(0, 9 * roll * (1 - rotation) + forward * Math.sin(tilt), -forward * Math.cos(tilt));
    } else {
      const speed = roll * Math.min(41, cruise * 0.3) + rotation * cruise * 0.25;
      // Raise the tail clear of the runway as the body pivots, even on a steep departure.
      const prior = smoothstep(rollSeconds, rollSeconds + rotationSeconds, this.priorAge);
      const priorTilt = this.angle * DEG2RAD * prior;
      const lift = rotation - prior + length * 0.5 * (Math.sin(tilt) - Math.sin(priorTilt));
      v.set(0, speed * Math.sin(tilt) + lift / dt, -speed * Math.cos(tilt));
    }
    this.position.addScaledVector(v, dt);
    return v.length();
  }

  private advance(dt: number, power: number, realDt: number) {
    this.elapsed += realDt;
    this.travelAge += dt;
    if (this.airframe && this.priorAge + 1e-9 < this.airframe.rollSeconds + this.airframe.rotationSeconds) {
      return this.depart(this.airframe, realDt);
    }
    this.glideAge = power > 0 ? 0 : this.glideAge + dt;
    const ignition = Math.min(1, this.travelAge / ARC.ignitionSeconds);
    const speed = this.nextSpeed(dt, power, ignition);
    const angle = this.coastAngle(dt, power, speed, ignition);
    const dx = Math.sin(this.heading),
      dz = Math.cos(this.heading);
    const stride = speed * Math.cos(angle);
    const v = this.velocity.set(stride * dx, speed * Math.sin(angle), stride * dz);
    this.settleDescent(dt, power);
    if (this.coastDrag && this.spent >= this.capacity) {
      const carry = Math.exp(-this.coastDrag * dt);
      v.x *= carry;
      v.z *= carry;
    }
    this.withoutSteering.copy(v);
    const pace = v.length();
    if (pace > 0) this.alignForward(v.divideScalar(pace));
    this.rotateInput(realDt);
    v.set(0, 0, 1).applyQuaternion(this.orientation);

    // At vertical, keep the previous heading and clip only the component crossing the pole.
    const along = dx * v.x + dz * v.z;
    if (along < 0) {
      v.set(v.x - along * dx, v.y, v.z - along * dz).normalize();
      this.alignForward(v);
    }
    if (Math.hypot(v.x, v.z) > 1e-8) this.heading = Math.atan2(v.x, v.z);
    v.multiplyScalar(pace);
    // Holding back can trade speed for height, never make an endless climb.
    // Blend into a sinking flight envelope after a grace period. Lateral inputs stay live.
    if (!power && this.glideAge > 1) {
      const reserve = this.wing && !this.damaged ? 8 : 3;
      // Recoverable lift is paid for with momentum. Cap only upward corrections.
      const sink = smoothstep(1, reserve + 2, this.glideAge);
      const previousY = this.priorVelocity.y;
      const limit =
        previousY > 0
          ? previousY - (ARC.fall + previousY * 0.08) * dt
          : Math.max(
              previousY - ARC.fall * dt,
              -Math.min(
                ARC.terminal.base + this.levels.propulsion * ARC.terminal.perLevel,
                ARC.slowFallSpeed + Math.max(0, this.glideAge - reserve) * 6,
              ),
            );
      if (v.y > limit) {
        v.y = lerp(v.y, limit, sink);
        const afterHorizontal = Math.hypot(v.x, v.z);
        const available =
          Math.hypot(this.priorVelocity.x, this.priorVelocity.z) * Math.exp(-dt * 0.003) + dt * 1.6;
        if (afterHorizontal > available) {
          v.x *= available / afterHorizontal;
          v.z *= available / afterHorizontal;
        }
        const magnitude = v.length();
        if (magnitude > 1e-6) {
          this.alignForward(v.divideScalar(magnitude));
          v.multiplyScalar(magnitude);
        }
      }
    }
    if (this.airframe) {
      // A turn costs speed. Lean is a visible response, independent of manual roll.
      const turn = this.released ? 0 : clamp(this.steering.yaw / this.yawShare, -1, 1);
      const bank = turn * this.airframe.bank;
      this.lean = lerp(this.lean, bank, ease(5 * this.airframe.handling ** 2, realDt));
      v.multiplyScalar(Math.exp(-this.airframe.turnDrag * turn * turn * realDt));
    }
    v.multiplyScalar(this.travelScale);
    this.meter = this.engineOn ? this.turnScore(realDt) : 1;
    this.position.addScaledVector(v, realDt);
    return v.length();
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
    const goal = this.finale;
    if (height > sea && goal?.active && goal.armed && inZone(goal.zone, p)) this.hit = goal.base;
    this.terrainContact = height > sea;
    return this.finish(height <= sea ? 'water' : 'ground');
  }

  private finish(cause: Result) {
    if (cause === 'ground' && !this.hit && this.world.targets?.length) {
      this.hit =
        courseSplash(this.world.targets, this.position, this.elapsed, this.levels, this.nuclear) ?? null;
    }
    this.cause = cause;
    this.phase = 'crashed';
    this.rememberPose();
    return 'finished' as const;
  }

  private rememberPose() {
    this.prior.copy(this.position);
    this.priorRotation.copy(this.orientation);
    this.priorWorldVelocity.copy(this.velocity);
    // All movement rules and steering use the speed before travel scaling.
    this.priorVelocity.copy(this.velocity).divideScalar(this.travelScale);
    this.priorAge = this.elapsed;
    this.priorLean = this.lean;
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
    if (this.released) this.travelScale = lerp(this.travelScale, 1, ease(3, dt));
    const travelDt = dt * this.travelScale;
    const power = this.useCharge(travelDt);
    const speed = this.advance(travelDt, holdsSpeed(power) ? ARC.hold : power, dt);
    if (this.finale && (this.interceptProgress > 0 || insideShield(this.finale.base, this.position))) {
      this.interceptProgress = Math.min(1, this.interceptProgress + dt / INTERCEPT_SECONDS);
      // The scripted catch plays out even if the player touches the ground inside the dome.
      this.position.y = Math.max(this.position.y, this.finale.base.y + 8);
      this.ground = this.finale.base.y;
      if (this.interceptProgress < 1) return;
      return this.finish('shield');
    }
    if (this.world.rangeLimit && this.distance >= this.world.rangeLimit) {
      return this.finish('outOfBounds');
    }
    const obstruction = this.structure(this.prior, this.position);
    if (this.world.targets?.length) {
      const hit = courseHit(this.world.targets, this.prior, this.position, this.priorAge, this.elapsed);
      if (hit && hit.at <= obstruction + 1e-8) {
        this.position.lerp(this.prior, 1 - hit.at);
        this.ground = this.world.groundHeightAt(this.position.x, this.position.z);
        // Place the road dust at the terrain height under the point of contact.
        this.directHit = true;
        this.hit = hit.target.road ? { ...hit.target, y: this.ground } : hit.target;
        return this.finish('ground');
      }
    }
    if (obstruction <= 1) {
      this.position.lerp(this.prior, 1 - obstruction);
      return this.finish('ground');
    }
    const { x, y, z } = this.position;
    const terrain = this.world.groundHeightAt(x, z);
    this.ground = Math.max(terrain, this.world.seaLevel);
    if (y <= this.ground) return this.contact();
    if (Math.max(Math.abs(x), Math.abs(z)) >= this.world.halfExtent) return this.finish('outOfBounds');
    if (this.defence.target) {
      if (this.defence.step(this.position, this.altitudeM, this.defenceStick, dt))
        return this.finish('defence');
    }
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
