/**
 * Per-tick missile update (arcade flight model). Spec: docs/specs/flight-model.md §2.4–2.6
 *
 * `stepMissile` MUTATES `state` in place and returns it. Module-level scratch objects below are
 * private temporaries, fully overwritten before each use, so results depend only on the inputs.
 */
import { Quaternion, Vector3 } from 'three';
import type { MissileParams } from '@/config/missiles';
import { GRAVITY_MPS2, MIN_DIRECTIONAL_SPEED_MPS } from '@/config/flight';
import type { ControlState } from '@/core/contracts';
import { clamp, moveTowards } from '@/core/math';
import type { WorldQuery } from '@/sim/world/types';
import { airDensity, authority, massKg, rollRateCapRadPerS, turnRateCapRadPerS } from '@/sim/flight';
import { classifyImpact, isOutOfBounds, sweepSurface } from './collision';
import { renderOrientation } from './readout';
import type { CrashCause, MissileState } from './types';

const BODY_FORWARD = new Vector3(0, 0, 1);
const fwd = new Vector3();
const vDir = new Vector3();
const axis = new Vector3();
const accel = new Vector3();
const sideslip = new Vector3();
const vOld = new Vector3();
const contact = new Vector3();
const deltaQ = new Quaternion();

/** Lag factor of a first-order response with time constant `tauS`. */
const lagFactor = (dt: number, tauS: number): number => 1 - Math.exp(-dt / tauS);

export function stepMissile(
  state: MissileState,
  controls: ControlState,
  params: MissileParams,
  world: WorldQuery,
  dt: number,
): MissileState {
  if (state.phase === 'crashed') return state;
  state.prevPosition.copy(state.position);
  renderOrientation(state, state.prevOrientation);
  state.throttle = moveTowards(state.throttle, clamp(controls.throttle, 0, 1), params.throttleSlewPerS * dt);
  state.timeS += dt;
  state.tick += 1;

  if (state.phase === 'onLauncher') {
    if (!controls.launch) return state;
    launch(state, params);
  }

  updateBodyRates(state, controls, params, dt);
  integrateOrientation(state, dt);
  applyWeathervane(state, params, dt);
  vOld.copy(state.velocity);
  integrateVelocity(state, params, world, dt);
  applyGrip(state, params, dt);
  state.position.addScaledVector(state.velocity, dt);
  updatePropulsionPhase(state, params, dt);
  updateBank(state, params, dt);
  updateGLoad(state, dt);
  resolveCollision(state, params, world);
  return state;
}

const hasBooster = (state: MissileState): boolean => state.phase === 'boost' || state.phase === 'onLauncher';

function launch(state: MissileState, params: MissileParams): void {
  state.phase = 'boost';
  state.boostTimeLeftS = params.boostDurationS;
  state.velocity.copy(BODY_FORWARD).applyQuaternion(state.orientation).multiplyScalar(params.launchSpeedMps);
}

function updateBodyRates(state: MissileState, c: ControlState, params: MissileParams, dt: number): void {
  const speed = state.velocity.length();
  const turnCap = turnRateCapRadPerS(params, speed, massKg(params, state.fuelKg, hasBooster(state)));
  const rollCap = rollRateCapRadPerS(params, speed);
  const k = lagFactor(dt, params.rateResponseS);
  const r = state.bodyRates;
  r.pitch = clamp(r.pitch + (clamp(c.pitch, -1, 1) * turnCap - r.pitch) * k, -turnCap, turnCap);
  r.yaw = clamp(r.yaw + (clamp(c.yaw, -1, 1) * turnCap - r.yaw) * k, -turnCap, turnCap);
  r.roll = clamp(r.roll + (clamp(c.roll, -1, 1) * rollCap - r.roll) * k, -rollCap, rollCap);
}

/** Body-frame integration: local angular velocity = (-pitch, -yaw, +roll), see spec §2.1. */
function integrateOrientation(state: MissileState, dt: number): void {
  const r = state.bodyRates;
  axis.set(-r.pitch, -r.yaw, r.roll);
  const rate = axis.length();
  if (rate === 0) return;
  deltaQ.setFromAxisAngle(axis.divideScalar(rate), rate * dt);
  state.orientation.multiply(deltaQ).normalize();
}

/** Below stall the nose swings toward the flight path. */
function applyWeathervane(state: MissileState, params: MissileParams, dt: number): void {
  const speed = state.velocity.length();
  if (speed >= params.stallSpeedMps || speed < MIN_DIRECTIONAL_SPEED_MPS) return;
  fwd.copy(BODY_FORWARD).applyQuaternion(state.orientation);
  vDir.copy(state.velocity).divideScalar(speed);
  const alpha = fwd.angleTo(vDir);
  axis.crossVectors(fwd, vDir);
  if (alpha === 0 || axis.lengthSq() === 0) return;
  const strength = params.weathervaneRatePerS * (1 - speed / params.stallSpeedMps);
  deltaQ.setFromAxisAngle(axis.normalize(), Math.min(alpha, strength * alpha * dt));
  state.orientation.premultiply(deltaQ).normalize();
}

function currentThrustN(state: MissileState, params: MissileParams): number {
  if (state.phase === 'boost') return params.boostThrustN;
  if (state.phase === 'flight' && state.fuelKg > 0) return state.throttle * params.maxThrustN;
  return 0;
}

function integrateVelocity(state: MissileState, params: MissileParams, world: WorldQuery, dt: number): void {
  const mass = massKg(params, state.fuelKg, hasBooster(state));
  const v = state.velocity;
  const speed = v.length();
  fwd.copy(BODY_FORWARD).applyQuaternion(state.orientation);
  accel.copy(fwd).multiplyScalar(currentThrustN(state, params) / mass);
  if (speed >= MIN_DIRECTIONAL_SPEED_MPS) {
    vDir.copy(v).divideScalar(speed);
    const cosA = clamp(fwd.dot(vDir), -1, 1);
    const sin2A = 1 - cosA * cosA;
    const rho = airDensity(state.position.y - world.seaLevel);
    const dragPerMass = (0.5 * rho * params.dragAreaM2 * (1 + params.aoaDragFactor * sin2A) * speed) / mass;
    accel.addScaledVector(v, -dragPerMass);
    sideslip.copy(v).addScaledVector(fwd, -v.dot(fwd));
    accel.addScaledVector(vDir, -params.inducedDragPerS * sideslip.length());
  }
  accel.y -= GRAVITY_MPS2;
  v.addScaledVector(accel, dt);
}

/** Arcade lift: rotate the velocity toward the nose, preserving its magnitude. */
function applyGrip(state: MissileState, params: MissileParams, dt: number): void {
  const v = state.velocity;
  const speed = v.length();
  if (speed < MIN_DIRECTIONAL_SPEED_MPS) return;
  fwd.copy(BODY_FORWARD).applyQuaternion(state.orientation);
  axis.crossVectors(v, fwd);
  if (axis.lengthSq() === 0) return;
  const alpha = v.angleTo(fwd);
  const k = params.gripPerS * authority(params, speed);
  v.applyAxisAngle(axis.normalize(), alpha * lagFactor(dt, 1 / k));
}

function updatePropulsionPhase(state: MissileState, params: MissileParams, dt: number): void {
  if (state.phase === 'boost') {
    state.boostTimeLeftS = Math.max(0, state.boostTimeLeftS - dt);
    if (state.boostTimeLeftS === 0) state.phase = state.fuelKg > 0 ? 'flight' : 'falling';
    return;
  }
  if (state.phase !== 'flight') return;
  const burn = params.burnRateKgPerS * state.throttle ** params.burnExponent * dt;
  state.fuelKg = Math.max(0, state.fuelKg - burn);
  if (state.fuelKg === 0) state.phase = 'falling';
}

function updateBank(state: MissileState, params: MissileParams, dt: number): void {
  const target = params.bankPerYawRate * state.bodyRates.yaw;
  state.bankRad += (target - state.bankRad) * lagFactor(dt, params.bankResponseS);
}

/** Normal component of proper acceleration, in g (1.0 in straight level flight). */
function updateGLoad(state: MissileState, dt: number): void {
  const v = state.velocity;
  const speed = v.length();
  accel.subVectors(v, vOld).divideScalar(dt);
  accel.y += GRAVITY_MPS2;
  if (speed >= MIN_DIRECTIONAL_SPEED_MPS) {
    vDir.copy(v).divideScalar(speed);
    accel.addScaledVector(vDir, -accel.dot(vDir));
  }
  state.gLoad = accel.length() / GRAVITY_MPS2;
}

function resolveCollision(state: MissileState, params: MissileParams, world: WorldQuery): void {
  if (sweepSurface(state.prevPosition, state.position, world, params.collisionRadiusM, contact)) {
    crash(state, classifyImpact(world, contact), contact);
  } else if (isOutOfBounds(world, state.position)) {
    crash(state, 'outOfBounds', state.position);
  }
}

function crash(state: MissileState, cause: CrashCause, at: Vector3): void {
  state.crash = {
    cause,
    position: at.clone(),
    velocity: state.velocity.clone(),
    speedMps: state.velocity.length(),
    timeS: state.timeS,
  };
  state.position.copy(at);
  state.velocity.set(0, 0, 0);
  state.bodyRates.pitch = 0;
  state.bodyRates.yaw = 0;
  state.bodyRates.roll = 0;
  state.phase = 'crashed';
}
