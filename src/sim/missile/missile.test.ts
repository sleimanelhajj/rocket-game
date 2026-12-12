import { Vector3 } from 'three';
import { MK1_DART, type MissileParams } from '@/config/missiles';
import { GRAVITY_MPS2 } from '@/config/flight';
import { terminalSpeedMps, turnRateCapRadPerS } from '@/sim/flight';
import { createFlyingMissileState, createMissileState, getMissileHud, stepMissile, toKinematicSnapshot } from './index';
import type { MissileState } from './index';
import { DT, controls, flatWorld, forwardOf, levelPose, poseFacing } from './test-helpers';
import type { ControlState } from '@/core/contracts';
import type { WorldQuery } from '@/sim/world/types';

const P = MK1_DART;
const SKY = flatWorld(0, -1000);

function run(state: MissileState, c: ControlState, seconds: number, world: WorldQuery = SKY, params: MissileParams = P) {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) stepMissile(state, c, params, world, DT);
  return state;
}

describe('launch (missile-baseline §2)', () => {
  it('stays on the launcher until launch is requested', () => {
    const s = createMissileState(P, levelPose(0, 10, 0));
    run(s, controls({ throttle: 1 }), 2);
    expect(s.phase).toBe('onLauncher');
    expect(s.position.toArray()).toEqual([0, 10, 0]);
    expect(s.velocity.length()).toBe(0);
    expect(s.fuelKg).toBe(P.fuelMaxKg);
  });

  it('leaves the rail along its forward axis at launch speed, then boosts into flight', () => {
    const railDir = new Vector3(1, 1, 1).normalize();
    const s = createMissileState(P, poseFacing(new Vector3(0, 5, 0), railDir));
    stepMissile(s, controls({ launch: true }), P, SKY, DT);
    expect(s.phase).toBe('boost');
    const dir = s.velocity.clone().normalize();
    expect(dir.dot(railDir)).toBeGreaterThan(0.999);
    expect(s.velocity.length()).toBeGreaterThan(P.launchSpeedMps);
    expect(s.velocity.length()).toBeLessThan(P.launchSpeedMps + 2);

    run(s, controls(), P.boostDurationS);
    expect(s.phase).toBe('flight');
    expect(s.fuelKg).toBeCloseTo(P.fuelMaxKg, 1); // booster burns no main fuel
    expect(s.velocity.length()).toBeGreaterThan(80);
  });
});

describe('propulsion and drag', () => {
  it('accelerates under full throttle toward top speed and not beyond', () => {
    const s = createFlyingMissileState(P, levelPose(0, 1000, 0), 100);
    let prev = s.velocity.length();
    run(s, controls({ throttle: 1 }), 5);
    expect(s.velocity.length()).toBeGreaterThan(prev);
    prev = s.velocity.length();
    let maxRatio = 0;
    for (let i = 0; i < 55 * 60; i++) {
      stepMissile(s, controls({ throttle: 1 }), P, SKY, DT);
      maxRatio = Math.max(maxRatio, s.velocity.length() / terminalSpeedMps(P, s.position.y - SKY.seaLevel));
    }
    expect(s.velocity.length()).toBeGreaterThan(prev);
    expect(maxRatio).toBeLessThan(1.02);
    expect(maxRatio).toBeGreaterThan(0.95);
  });

  it('slows down with zero throttle', () => {
    const s = createFlyingMissileState(P, levelPose(0, 1000, 0), 200);
    run(s, controls({ throttle: 0 }), 5);
    expect(s.throttle).toBe(0);
    expect(s.velocity.length()).toBeLessThan(170);
  });

  it('slews throttle at the spec rate', () => {
    const s = createFlyingMissileState(P, levelPose(0, 1000, 0), 150);
    run(s, controls({ throttle: 0 }), 0.2);
    expect(s.throttle).toBeCloseTo(P.initialThrottle - P.throttleSlewPerS * 0.2, 2);
  });
});

describe('fuel', () => {
  it('burns at burnRate at full throttle', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 150);
    run(s, controls({ throttle: 1 }), 10);
    expect(s.fuelKg).toBeCloseTo(P.fuelMaxKg - P.burnRateKgPerS * 10, 1);
  });

  it('burns proportionally to throttle', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 150);
    s.throttle = 0.5;
    run(s, controls({ throttle: 0.5 }), 10);
    expect(s.fuelKg).toBeCloseTo(P.fuelMaxKg - P.burnRateKgPerS * 0.5 ** P.burnExponent * 10, 1);
  });

  it('stops thrust and starts falling when fuel runs out', () => {
    const s = createFlyingMissileState(P, levelPose(0, 3000, 0), 150);
    s.fuelKg = 0.5;
    run(s, controls({ throttle: 1 }), 1);
    expect(s.fuelKg).toBe(0);
    expect(s.phase).toBe('falling');
    const v0 = s.velocity.length();
    run(s, controls({ throttle: 1 }), 3);
    expect(s.velocity.length()).toBeLessThan(v0);
    expect(getMissileHud(s, P, SKY).fuelFraction).toBe(0);
  });

  it('mass drops as fuel burns', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 150);
    const cap0 = turnRateCapRadPerS(P, 100, P.dryMassKg + s.fuelKg);
    run(s, controls({ throttle: 1 }), 20);
    expect(turnRateCapRadPerS(P, 100, P.dryMassKg + s.fuelKg)).toBeGreaterThan(cap0);
  });
});

describe('steering', () => {
  it('pitch-up input raises the nose and climbs', () => {
    const s = createFlyingMissileState(P, levelPose(0, 1000, 0), 140);
    run(s, controls({ pitch: 1 }), 0.5);
    expect(forwardOf(s.orientation).y).toBeGreaterThan(0.3);
    run(s, controls(), 2);
    expect(s.position.y).toBeGreaterThan(1050);
  });

  it('yaw-right input turns toward the body right (-X for a +Z-facing missile)', () => {
    const s = createFlyingMissileState(P, levelPose(0, 1000, 0), 140);
    run(s, controls({ yaw: 1 }), 0.5);
    expect(forwardOf(s.orientation).x).toBeLessThan(-0.3);
  });

  it('turn rate never exceeds the turn cap (authority + mass)', () => {
    const s = createFlyingMissileState(P, levelPose(0, 3000, 0), 100);
    let maxRatio = 0;
    for (let i = 0; i < 120; i++) {
      const cap = turnRateCapRadPerS(P, s.velocity.length(), P.dryMassKg + s.fuelKg);
      stepMissile(s, controls({ yaw: 1, throttle: 0.3 }), P, SKY, DT);
      maxRatio = Math.max(maxRatio, Math.abs(s.bodyRates.yaw) / cap);
    }
    expect(maxRatio).toBeLessThanOrEqual(1 + 1e-9);
    expect(maxRatio).toBeGreaterThan(0.95);
  });

  it('respects the G-limit at high speed', () => {
    const s = createFlyingMissileState(P, levelPose(0, 3000, 0), 220);
    let maxLatRatio = 0;
    const prevDir = s.velocity.clone().normalize();
    for (let i = 0; i < 180; i++) {
      const speedBefore = s.velocity.length();
      stepMissile(s, controls({ yaw: 1 }), P, SKY, DT);
      expect(Math.abs(s.bodyRates.yaw)).toBeLessThanOrEqual(P.maxLateralAccelMps2 / speedBefore + 1e-9);
      const dir = s.velocity.clone().normalize();
      const lateralAccel = (prevDir.angleTo(dir) / DT) * s.velocity.length();
      maxLatRatio = Math.max(maxLatRatio, lateralAccel / (P.maxLateralAccelMps2 + GRAVITY_MPS2));
      prevDir.copy(dir);
    }
    // velocity turns no faster than the G-limit allows (gravity may add up to 1 g)
    expect(maxLatRatio).toBeLessThan(1.02);
    expect(s.gLoad).toBeGreaterThan(5);
    expect(s.gLoad).toBeLessThan(P.maxLateralAccelMps2 / GRAVITY_MPS2 + 1.5);
  });

  it('bleeds speed in a hard turn', () => {
    const straight = createFlyingMissileState(P, levelPose(0, 3000, 0), 200);
    const turning = createFlyingMissileState(P, levelPose(0, 3000, 0), 200);
    run(straight, controls({ throttle: 0.5 }), 3);
    run(turning, controls({ throttle: 0.5, yaw: 1 }), 3);
    expect(turning.velocity.length()).toBeLessThan(straight.velocity.length() - 15);
  });

  it('reports ~1 g in steady flight', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 150);
    run(s, controls({ throttle: 0.6 }), 3);
    expect(s.gLoad).toBeGreaterThan(0.8);
    expect(s.gLoad).toBeLessThan(1.2);
  });

  it('noses over (weathervanes) when slow and nose-high', () => {
    const s = createFlyingMissileState(P, poseFacing(new Vector3(0, 3000, 0), new Vector3(0, 1, 1)), 60);
    s.fuelKg = 0;
    s.phase = 'falling';
    run(s, controls({ throttle: 0 }), 8);
    expect(forwardOf(s.orientation).y).toBeLessThan(0);
  });
});

describe('outputs', () => {
  it('HUD reports speed, altitude above ground, fuel, throttle, gLoad, phase', () => {
    const world = flatWorld(100, 0);
    const s = createFlyingMissileState(P, levelPose(0, 600, 0), 150);
    const hud = getMissileHud(s, P, world);
    expect(hud.speedMps).toBeCloseTo(150, 6);
    expect(hud.altitudeM).toBeCloseTo(500, 6);
    expect(hud.fuelFraction).toBe(1);
    expect(hud.throttle).toBe(P.initialThrottle);
    expect(hud.phase).toBe('flight');
    expect(typeof hud.gLoad).toBe('number');
  });

  it('snapshot includes cosmetic bank but leaves the flight orientation unchanged', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 140);
    run(s, controls({ yaw: 1 }), 1);
    expect(s.bankRad).toBeGreaterThan(0);
    const snap = toKinematicSnapshot(s);
    expect(snap.position.equals(s.position)).toBe(true);
    expect(snap.velocity.equals(s.velocity)).toBe(true);
    expect(snap.orientation.angleTo(s.orientation)).toBeCloseTo(s.bankRad, 6);
    expect(snap.position).not.toBe(s.position);
  });

  it('keeps the previous pose for interpolation', () => {
    const s = createFlyingMissileState(P, levelPose(0, 2000, 0), 140);
    const before = s.position.clone();
    stepMissile(s, controls(), P, SKY, DT);
    expect(s.prevPosition.equals(before)).toBe(true);
    expect(s.position.z).toBeGreaterThan(before.z);
  });
});

describe('determinism', () => {
  it('same inputs produce an identical state', () => {
    const script = (i: number): ControlState =>
      controls({ pitch: Math.sin(i * 0.05), yaw: Math.cos(i * 0.031), roll: i % 200 < 50 ? 0.5 : 0, throttle: (i % 300) / 300, launch: i === 10 });
    const world = flatWorld(0, -10);
    const simulate = () => {
      const s = createMissileState(P, poseFacing(new Vector3(0, 3, 0), new Vector3(0, 1, 2)));
      for (let i = 0; i < 1200; i++) stepMissile(s, script(i), P, world, DT);
      return s;
    };
    expect(simulate()).toEqual(simulate());
  });
});
