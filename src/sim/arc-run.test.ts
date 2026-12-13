import { Quaternion, Vector3 } from 'three';
import { NEUTRAL_CONTROLS as quiet, type ControlState } from '@/core';
import { DEFAULT_CAREER } from '@/config/career';
import { TOMAHAWK } from '@/config/missiles';
import { createFlyingMissileState, stepMissile } from './missile';
import { ArcRun } from './arc-run';

const world = { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 100000 };
const pad = { x: 0, z: 0, heightM: 0 };
const pose = { position: new Vector3(0, 4, 0), orientation: new Quaternion() };
const start = { ...quiet, launch: true };
const dt = 1 / 60;
function play(
  angle = 45,
  levels: Partial<typeof DEFAULT_CAREER.levels> = {},
  controls: Partial<ControlState> = {},
  limit = 3000,
) {
  const r = new ArcRun(world, pad, { ...DEFAULT_CAREER.levels, ...levels }, angle, pose);
  for (let i = 0; i < limit && r.phase !== 'crashed'; i++) r.step({ ...start, ...controls }, dt);
  return r;
}
it('waits for launch, clamps the gate and closes once', () => {
  const r = play(100, {}, { launch: false }, 10);
  expect(r.phase).toBe('prelaunch');
  expect(r.angle).toBe(85);
  r.aim(-5);
  expect(r.angle).toBe(0);
  expect(r.step(start, dt)).toBe('launched');
  r.aim(45);
  expect(r.angle).toBe(0);
  const done = play();
  expect(done.phase).toBe('crashed');
  expect(done.step(start, dt)).toBeUndefined();
});
it('rewards fuel, starting angle, steering and propulsion on the new curve', () => {
  const basic = play().distance;
  expect(basic).toBeGreaterThan(95);
  expect(play(45, { fuel: 1 }).distance).toBeGreaterThan(basic);
  expect(play(20).distance).toBeLessThan(basic);
  expect(play(20, {}, { pitch: 1 }).distance).toBeGreaterThan(play(20).distance);
  expect(play(45, { propulsion: 1 }).distance).toBeGreaterThan(basic);
});

it('builds speed, holds at half throttle and loses speed on release without snapping down', () => {
  const r = play(20, { fuel: 40, propulsion: 40, controls: 40, structure: 2 }, {}, 1);
  let speed = 0;
  for (let i = 0; i < 60 * 7; i++) {
    r.step(quiet, dt);
    expect(r.hud().speedMps).toBeGreaterThan(speed);
    speed = r.velocity.length();
    if (i === 0) expect(speed).toBeLessThan(1);
    if (i === 60) expect(speed).toBeLessThan(200);
  }
  expect(r.crossedMach).toBe(true);
  for (let i = 0; i < 60; i++) r.step({ ...quiet, throttle: 0.5 }, dt);
  expect(r.velocity.length()).toBeCloseTo(speed, 6);
  const before = r.orientation.clone();
  const fuel = r.fuelFraction;
  r.step({ ...quiet, throttle: 0 }, dt);
  expect(r.orientation.angleTo(before)).toBeLessThan(0.01);
  expect(r.velocity.length()).toBeLessThan(speed);
  expect(r.fuelFraction).toBe(fuel);
  const slow = r.velocity.length();
  r.step(quiet, dt);
  expect(r.velocity.length()).toBeGreaterThan(slow);
});

it('fires the first crossing once, even after a drop below Mach 1', () => {
  const levels = { fuel: 40, propulsion: 40, controls: 40 };
  const failed = play(20, levels);
  expect(failed.phase).toBe('crashed');
  expect(failed.cause).toBe('shockwave');
  expect(failed.crossedMach).toBe(true);
  expect(failed.hud().altitudeM).toBeGreaterThan(0);
  expect(failed.step(quiet, dt)).toBeUndefined();
  const r = play(20, { ...levels, structure: 1 }, {}, 150);
  expect(r.crossedMach).toBe(true);
  for (let i = 0; i < 300; i++) r.step({ ...quiet, throttle: 0 }, dt);
  expect(r.hud().speedMps).toBeLessThan(340);
  expect(r.crossedMach).toBe(true);
  for (let i = 0; i < 60 * 26; i++) r.step(quiet, dt);
  expect(r.hud().speedMps).toBeGreaterThan(1010);
  expect(r.hud().speedMps).toBeLessThanOrEqual(1020);
  expect(r.gLoad).toBe(1);
  expect(r.phase).toBe('cruise');
});

it('spends charge on power, coasts, and drops when unpowered', () => {
  const reduced = play(45, {}, { throttle: 0.7 }, 150);
  const full = play(45, {}, {}, 150);
  expect(reduced.fuelFraction).toBeGreaterThan(full.fuelFraction);
  expect(reduced.distance).toBeLessThan(full.distance);
  expect(play(45, {}, { throttle: 0 }).distance).toBeLessThan(15);
  const coast = play(45, {}, {}, 255);
  expect(coast.phase).toBe('coast');
  expect(coast.fuelFraction).toBe(0);
  expect(coast.hud().speedMps).toBeLessThan(play(45, {}, {}, 241).hud().speedMps);
});
it('unlocks pitch, stronger cross-lane steering, then level gliding', () => {
  const go = (controls: number, pitch = 1) => play(20, { controls, structure: 1 }, { pitch, yaw: 1 }, 60);
  const gain = (controls: number) => go(controls).position.y - go(controls, 0).position.y;
  expect(gain(0)).toBeGreaterThan(0);
  expect(gain(1)).toBeGreaterThan(gain(0) * 4);
  expect(Math.abs(go(14).position.x)).toBeGreaterThan(Math.abs(go(1).position.x) * 2);
  expect(play(0, {}, {}, 60).position.y).toBeLessThan(4);
  expect(play(0, { controls: 40 }, {}, 180).position.y).toBeCloseTo(4);
  expect(play(0, { controls: 40 }).phase).toBe('crashed');
});

const fast = { fuel: 40, propulsion: 40, controls: 40, structure: 1 };
const turn = { ...start, pitch: 1, yaw: 1 };

describe('practice fuel', () => {
  it('keeps a full tank past normal depletion without overriding throttle, hold or coast', () => {
    const levels = { ...DEFAULT_CAREER.levels, controls: 40 };
    const run = new ArcRun(world, pad, levels, 0, pose, true);
    run.step({ ...start, throttle: 0 }, dt);
    expect(run.phase).toBe('prelaunch');
    run.step(start, dt);
    for (let i = 0; i < 360; i++) run.step(quiet, dt);
    expect(run.hud().fuelFraction).toBe(1);
    expect(run.engineOn).toBe(true);
    const speed = run.velocity.length();
    for (let i = 0; i < 12; i++) run.step({ ...quiet, throttle: 0.5 }, dt);
    expect(run.velocity.length()).toBeCloseTo(speed, 8);
    for (let i = 0; i < 12; i++) run.step({ ...quiet, throttle: 0 }, dt);
    expect(run.phase).toBe('coast');
    expect(run.engineOn).toBe(false);
    expect(run.velocity.length()).toBeLessThan(speed);
    run.step(quiet, dt);
    expect(run.engineOn).toBe(true);
    expect(run.fuelFraction).toBe(1);
    expect(play(0, levels, {}, 361).fuelFraction).toBe(0);
  });

  it('still ends at an unprotected Mach crossing', () => {
    const run = new ArcRun(world, pad, { ...fast, structure: 0, income: 0 }, 20, pose, true);
    for (let i = 0; i < 180; i++) run.step(start, dt);
    expect(run.phase).toBe('crashed');
    expect(run.cause).toBe('shockwave');
    expect(run.fuelFraction).toBe(1);
  });
});

describe('roll-relative steering', () => {
  const levels = { ...fast, propulsion: 20, structure: 2 };
  function banked(roll: number, inverted = false) {
    const run = play(0, levels, {}, 300);
    const up = new Vector3();
    for (let i = 0; i < 240; i++) {
      run.step({ ...quiet, roll }, dt);
      if (up.set(0, 1, 0).applyQuaternion(run.orientation).y <= (inverted ? -0.999 : 0.01)) break;
    }
    expect(up.y).toBeCloseTo(inverted ? -1 : 0, 1);
    expect(run.velocity.y).toBeCloseTo(0, 8);
    expect(run.velocity.x).toBeCloseTo(0, 8);
    expect(run.gLoad).toBe(1);
    return run;
  }

  it.each([
    { roll: 1, pitch: 1, yaw: 0, inverted: false },
    { roll: -1, pitch: 1, yaw: 0, inverted: false },
    { roll: 1, pitch: 0, yaw: 1, inverted: false },
    { roll: -1, pitch: 0, yaw: 1, inverted: false },
    { roll: 1, pitch: 1, yaw: -0.6, inverted: true },
    { roll: -1, pitch: -0.4, yaw: 1, inverted: true },
  ])('matches Play orientation after banking with $roll (pitch $pitch, yaw $yaw)', (input) => {
    const run = banked(input.roll, input.inverted);
    const free = createFlyingMissileState(TOMAHAWK, run, run.velocity.length());
    free.bodyRates.roll = run.rollRate;
    free.fuelKg = TOMAHAWK.refMassKg - TOMAHAWK.dryMassKg;
    const command = { ...quiet, pitch: input.pitch, yaw: input.yaw, roll: -input.roll };
    stepMissile(free, command, TOMAHAWK, world, dt);
    run.step(command, dt);
    const aim = new Vector3(0, 0, 1).applyQuaternion(free.orientation);
    expect(run.orientation.angleTo(free.orientation)).toBeLessThan(1e-7);
    expect(run.velocity.clone().normalize().distanceTo(aim)).toBeLessThan(1e-8);
  });

  it.each([-1, 1])('continues to pitch along the banked direction after roll release (%i)', (roll) => {
    const run = banked(roll);
    for (let i = 0; i < 15; i++) run.step({ ...quiet, pitch: 1 }, dt);
    expect(run.velocity.x * roll).toBeLessThan(-1);
    expect(Math.abs(run.velocity.y)).toBeLessThan(Math.abs(run.velocity.x) * 0.5);
  });

  it('stays continuous when rolling and steering away from a vertical climb', () => {
    const run = play(85, { ...fast, structure: 2 }, { pitch: 1 }, 280);
    expect(run.velocity.clone().normalize().y).toBeCloseTo(1, 8);
    const before = run.orientation.clone();
    for (let i = 0; i < 300; i++) {
      run.step({ ...quiet, roll: 1, yaw: i > 80 ? 1 : 0, pitch: i > 80 ? -1 : 1 }, dt);
      expect(before.angleTo(run.orientation)).toBeLessThan(0.05);
      before.copy(run.orientation);
      expect(
        run.velocity
          .clone()
          .normalize()
          .distanceTo(new Vector3(0, 0, 1).applyQuaternion(before)),
      ).toBeLessThan(1e-8);
    }
    expect(run.phase).toBe('cruise');
    expect(run.velocity.clone().normalize().y).toBeLessThan(0.99);
  });
});

describe('steering through a throttle cut', () => {
  const idle = { ...quiet, throttle: 0 };
  function moving(fuel: number, speed: number, controls = 40) {
    const run = play(20, { ...fast, controls, fuel, structure: 2 }, {}, 241);
    expect(run.phase).not.toBe('crashed');
    run.position.y = 36000;
    run.velocity.set(0, 0, speed);
    run.orientation.identity();
    return run;
  }

  it.each([0, 0.25, 0.5, 1])('responds to the same local input at throttle %f and on empty', (throttle) => {
    const turnAt = (fuel: number, amount: number) => {
      const r = moving(fuel, 185);
      const baseline = moving(fuel, 185);
      r.step({ ...quiet, throttle: amount, pitch: 1, yaw: -1, roll: 1 }, dt);
      baseline.step({ ...quiet, throttle: amount }, dt);
      return baseline.orientation.clone().invert().multiply(r.orientation);
    };
    const reference = turnAt(40, 1);
    expect(reference.angleTo(new Quaternion())).toBeGreaterThan(0.0005);
    expect(turnAt(40, throttle).angleTo(reference)).toBeLessThan(1e-7);
    expect(turnAt(0, throttle).angleTo(reference)).toBeLessThan(1e-7);
  });

  it('softens inputs near rest and keeps them effective at speed even after depletion', () => {
    const turn = (speed: number) => {
      const run = moving(0, speed);
      run.step({ ...idle, yaw: 1 }, dt);
      return Math.abs(run.yawRate);
    };
    expect(turn(0)).toBe(0);
    expect(turn(1)).toBeLessThan(turn(30));
    expect(turn(30)).toBeLessThan(turn(185));
  });

  it.each([0, 40])('retains diagonal motion through a long drop (fuel level %i)', (fuel) => {
    const r = moving(fuel, 250);
    r.velocity.set(150, -40, 200);
    const before = r.fuelFraction;
    for (let i = 0; i < 60 * 25; i++) r.step(idle, dt);
    expect(r.velocity.x).toBeGreaterThan(25);
    expect(r.velocity.z).toBeGreaterThan(30);
    expect(r.velocity.x / r.velocity.z).toBeCloseTo(0.75, 7);
    expect(r.velocity.y).toBeLessThan(-40);
    expect(r.fuelFraction).toBe(before);
    expect(r.engineOn).toBe(false);
  });

  it.each([-1, 1])('leaves an unpowered vertical fall on either pitch input (%i)', (pitch) => {
    const r = moving(0, 200);
    r.velocity.set(0, -200, 0);
    r.orientation.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    for (let i = 0; i < 120; i++) r.step(idle, dt);
    expect(Math.hypot(r.velocity.x, r.velocity.z)).toBeLessThan(1e-6);
    expect(new Vector3(0, 0, 1).applyQuaternion(r.visualOrientation).y).toBeCloseTo(-1, 5);
    for (let i = 0; i < 30; i++) r.step({ ...idle, pitch }, dt);
    expect(r.velocity.z * pitch).toBeGreaterThan(5);
    expect(r.velocity.y).toBeLessThan(0);
    expect(r.fuelFraction).toBe(0);
  });

  it('keeps pitch relative to the bank when coasting', () => {
    const r = moving(0, 210);
    r.orientation.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
    for (let i = 0; i < 15; i++) r.step({ ...idle, pitch: 1 }, dt);
    expect(r.velocity.x).toBeLessThan(-2);
    expect(r.velocity.y).toBeLessThan(0);
  });

  it('keeps a tiny nonzero throttle close to idle during a long drop', () => {
    const drop = (throttle: number) => {
      const run = moving(40, 200);
      run.velocity.set(90, -180, 30);
      for (let i = 0; i < 900; i++) run.step({ ...idle, throttle }, dt);
      return run.velocity.clone();
    };
    expect(drop(0.001).distanceTo(drop(0))).toBeLessThan(1);
  });

  it('follows a turning path faster with fins, without a lasting tilt', () => {
    const lag = (controls: number) => {
      const run = moving(40, 170, controls);
      run.velocity.set(0, 0, 170);
      for (let i = 0; i < 60; i++) run.step(quiet, dt);
      run.velocity.set(0, -30, 170);
      for (let i = 0; i < 30; i++) run.step(idle, dt);
      return run.orientation.angleTo(run.visualOrientation);
    };
    expect(lag(1)).toBeLessThan(lag(0));
    expect(lag(14)).toBeLessThan(lag(1));
  });

  it('does not snap the view when power returns during a turnover', () => {
    const run = moving(40, 100);
    run.velocity.set(0, -100, 0);
    for (let i = 0; i < 12; i++) run.step(idle, dt);
    const prior = run.visualOrientation.clone();
    run.step(quiet, dt);
    expect(run.visualOrientation.angleTo(prior)).toBeLessThan(0.04);
  });

  it('turns over smoothly in a straight vertical coast and preserves the bank axis', () => {
    const r = moving(0, 20);
    r.orientation.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    r.velocity.set(0, 20, 0);
    const before = r.visualOrientation.clone();
    let largest = 0;
    for (let i = 0; i < 390; i++) {
      r.step(idle, dt);
      largest = Math.max(largest, r.visualOrientation.angleTo(before));
      before.copy(r.visualOrientation);
    }
    expect(largest).toBeLessThan(0.02);
    expect(new Vector3(1, 0, 0).applyQuaternion(r.visualOrientation).x).toBeCloseTo(1, 5);
    expect(new Vector3(0, 0, 1).applyQuaternion(r.visualOrientation).y).toBeCloseTo(-1, 5);
    expect(Math.hypot(r.velocity.x, r.velocity.z)).toBeLessThan(1e-6);
  });
});

describe('long unpowered descents', () => {
  const idle = { ...quiet, throttle: 0 };

  it.each([
    { source: 'empty starter', levels: {}, ticks: 241, command: quiet, target: 120 },
    { source: 'empty mid-level', levels: { propulsion: 16 }, ticks: 241, command: quiet, target: 240 },
    { source: 'last subsonic level', levels: { propulsion: 26 }, ticks: 241, command: quiet, target: 315 },
    { source: 'slow idle', levels: { ...fast, controls: 14 }, ticks: 31, command: idle, target: 420 },
    { source: 'fast idle', levels: { ...fast, controls: 14 }, ticks: 241, command: idle, target: 420 },
  ])('settles at the build pace without a jump ($source)', ({ levels, ticks, command, target }) => {
    const run = play(45, levels, {}, ticks);
    // Give the same run enough clearance to observe the tail of its motion.
    run.position.y = 36000;
    const cutoff = run.velocity.length();
    const fuel = run.fuelFraction;
    const previous = run.orientation.clone();
    let maxAngle = 0;
    let largestChange = 0;
    for (let i = 0; i < 60 * 80; i++) {
      const speed = run.velocity.length();
      run.step(command, dt);
      if (i === 0) expect(run.velocity.length()).toBeLessThan(cutoff);
      maxAngle = Math.max(maxAngle, previous.angleTo(run.orientation));
      largestChange = Math.max(largestChange, Math.abs(run.velocity.length() - speed));
      previous.copy(run.orientation);
    }
    expect(run.phase).toBe('coast');
    if (target < 340) expect(run.crossedMach).toBe(false);
    expect(run.fuelFraction).toBe(fuel);
    expect(maxAngle).toBeLessThan(0.02);
    expect(largestChange).toBeLessThan(3);
    expect(run.hud().speedMps).toBeCloseTo(run.velocity.length(), 8);
    expect(run.velocity.y).toBeCloseTo(-target, 1);
    expect(Math.hypot(run.velocity.x, run.velocity.z)).toBeGreaterThan(0.1);
    const before = run.position.y;
    for (let i = 0; i < 60; i++) run.step(command, dt);
    expect(before - run.position.y).toBeCloseTo(target, 1);
  });

  it('keeps the winged glide before transitioning to a long fall on empty', () => {
    const run = play(0, fast, {}, 36 * 60 + 1);
    expect(run.fuelFraction).toBe(0);
    run.position.y = 36000;
    for (let i = 0; i < 6 * 60; i++) run.step(quiet, dt);
    expect(run.velocity.y).toBeCloseTo(-6, 0);
    expect(run.velocity.z).toBeGreaterThan(600);
    for (let i = 0; i < 80 * 60; i++) run.step(quiet, dt);
    expect(run.hud().speedMps).toBeGreaterThan(420);
    expect(run.velocity.z).toBeGreaterThan(10);
    expect(run.velocity.y).toBeCloseTo(-420, 1);
  });

  it('allows a fresh speed hold and a new coast after a long idle drop', () => {
    const run = play(20, { ...fast, controls: 14 }, {}, 241);
    run.position.y = 36000;
    for (let i = 0; i < 80 * 60; i++) run.step(idle, dt);
    const settled = run.velocity.length();
    expect(run.velocity.y).toBeCloseTo(-420, 1);
    expect(settled).toBeGreaterThan(420);
    expect(run.snapshot(1).orientation.angleTo(run.orientation)).toBeLessThan(0.005);
    const fuel = run.fuelFraction;
    for (let i = 0; i < 60; i++) run.step({ ...quiet, throttle: 0.5 }, dt);
    expect(run.snapshot(1).orientation.angleTo(run.orientation)).toBeLessThan(1e-7);
    expect(run.fuelFraction).toBeLessThan(fuel);
    expect(run.velocity.length()).toBeCloseTo(settled, 6);
    for (let i = 0; i < 60; i++) run.step(idle, dt);
    expect(run.velocity.z).toBeGreaterThan(1);
    expect(run.velocity.length()).toBeLessThan(settled);
  });
});

describe('coasting display pose', () => {
  it.each([0, 1, 14, 28, 40])('tracks the actual descent at Controls %i', (controls) => {
    const run = play(45, { controls }, {}, 240);
    run.position.y = 36000;
    const previous = run.snapshot(1).orientation.clone();
    let biggestStep = 0;
    for (let i = 0; i < 60 * 60; i++) {
      run.step(quiet, dt);
      const rotation = run.snapshot(1).orientation;
      biggestStep = Math.max(biggestStep, rotation.angleTo(previous));
      previous.copy(rotation);
    }
    expect(biggestStep).toBeLessThan(0.02);
    expect(run.fuelFraction).toBe(0);
    expect(run.velocity.y).toBeCloseTo(-120, 1);
    expect(run.velocity.z).toBeGreaterThan(1);
    const frame = run.snapshot(1);
    expect(frame.velocity).toEqual(run.velocity);
    const nose = new Vector3(0, 0, 1).applyQuaternion(frame.orientation);
    expect(nose.angleTo(run.velocity)).toBeLessThan(0.005);
  });

  it('preserves the last heading and bank through interpolation, pause, impact and retry', () => {
    const heading = 0.65;
    const levels = { ...DEFAULT_CAREER.levels, controls: 40 };
    const rotated = {
      ...pose,
      orientation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading),
    };
    const run = new ArcRun(world, pad, levels, 45, rotated);
    run.step(start, dt);
    run.position.y = 36000;
    for (let i = 0; i < 60 * 60; i++) run.step(quiet, dt);
    const before = run.snapshot(1).orientation.clone();
    const nose = new Vector3(0, 0, 1).applyQuaternion(before);
    expect(Math.atan2(nose.x, nose.z)).toBeCloseTo(heading, 5);
    run.step({ ...quiet, roll: 1 }, dt);
    const after = run.snapshot(1).orientation.clone();
    expect(after.angleTo(before)).toBeGreaterThan(0);
    expect(new Vector3(0, 0, 1).applyQuaternion(after).distanceTo(nose)).toBeLessThan(0.001);
    const midpoint = run.snapshot(0.5).orientation.clone();
    expect(midpoint.angleTo(before.slerp(after, 0.5))).toBeLessThan(1e-7);
    expect(run.snapshot().orientation).toEqual(midpoint);
    run.position.y = 0.2;
    expect(run.step(quiet, dt)).toBe('finished');
    const final = run.snapshot(0).orientation.clone();
    expect(run.snapshot(1).orientation).toEqual(final);
    expect(final.angleTo(run.orientation)).toBeLessThan(0.005);
    const retry = new ArcRun(world, pad, levels, 45, rotated);
    expect(retry.snapshot(0).orientation.angleTo(retry.orientation)).toBeLessThan(1e-7);
  });

  it('still settles onto the direction of travel after losing the wing benefit', () => {
    const run = play(10, fast, { yaw: 1 }, 335);
    expect(run.damaged).toBe(true);
    run.position.y = 100000;
    for (let i = 0; i < 120 * 60; i++) run.step(quiet, dt);
    expect(run.phase).toBe('coast');
    expect(run.snapshot(1).orientation.angleTo(run.orientation)).toBeLessThan(0.005);
  });
});

it('keeps the meter at rest during launch, straight travel, automatic arcs and roll alone', () => {
  for (const input of [quiet, { ...quiet, roll: 1 }]) {
    const r = play(20, fast, {}, 1);
    for (let i = 0; i < 240; i++) {
      r.step(input, dt);
      expect(r.hud().gLoad).toBe(1);
    }
    expect(r.damaged).toBe(false);
  }
});

it('gives starter controls a small quicker response without lowering lateral limits at the first unlock', () => {
  const input = { pitch: 1, yaw: 1, roll: 1 };
  const starter = play(20, {}, input, 5);
  const first = play(20, { controls: 1 }, input, 5);
  for (const axis of ['yaw', 'roll'] as const) {
    expect(starter.steering[axis]).toBeGreaterThan(first.steering[axis]);
    expect(starter.steering[axis]).toBeLessThanOrEqual(first.steering[axis] * 1.1);
  }
  expect(play(20, {}, input, 75).steering.pitch).toBeCloseTo(0.155, 2);
});

it('keeps slow steering and a barely turning starter safe regardless of held keys', () => {
  const slow = play(20, { controls: 40 }, turn, 90);
  expect(slow.engineOn).toBe(true);
  expect(slow.gLoad).toBe(1);
  expect(slow.damaged).toBe(false);
  const basic = play(20, { ...fast, controls: 0 }, { ...turn, roll: 1 }, 96);
  expect(basic.engineOn).toBe(true);
  expect(basic.gLoad).toBeLessThan(1.5);
  expect(basic.damaged).toBe(false);
  const gentle = play(20, fast, { yaw: 0.1 }, 100);
  expect(gentle.gLoad).toBeLessThan(1.2);
  expect(gentle.damaged).toBe(false);
  const oneAxis = play(20, fast, { yaw: 1 }, 150);
  expect(oneAxis.gLoad).toBeGreaterThan(gentle.gLoad);
  expect(oneAxis.gLoad).toBeLessThanOrEqual(7);
  expect(oneAxis.damaged).toBe(false);
});

it('uses actual pace and visible turning for the score, with no load from roll or coasting', () => {
  const score = (propulsion: number, roll = 0, yaw = 1) => {
    const run = play(0, { ...fast, propulsion, structure: 2 }, {}, 1);
    // Banked yaw can now steer down, so keep the scoring sample clear of terrain.
    run.position.y = 5000;
    for (let i = 1; i < 265; i++) run.step({ ...quiet, yaw, roll }, dt);
    expect(run.phase).toBe('cruise');
    return run.gLoad;
  };
  expect(score(20)).toBeLessThan(score(30));
  expect(score(30)).toBeLessThan(score(40));
  expect(score(40, 1, 0)).toBe(1);
  expect(score(40, 1)).toBeGreaterThan(1);
  expect(score(40)).toBe(9);
  const coast = play(0, fast, { yaw: 1 }, 255);
  expect(coast.gLoad).toBeGreaterThan(7);
  coast.step({ ...turn, throttle: 0 }, dt);
  expect(coast.gLoad).toBe(1);
  expect(coast.damaged).toBe(false);
});

it('does not invent a turn when the visible heading stays straight despite an input', () => {
  const r = play(85, { ...fast, structure: 2 }, { pitch: 1 }, 280);
  expect(r.gLoad).toBe(1);
});

it('clears a high-speed warning between short bursts', () => {
  const r = play(20, fast, {}, 320);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 38; j++) r.step(turn, dt);
    expect(r.gLoad).toBeGreaterThan(7);
    for (let j = 0; j < 36; j++) r.step(quiet, dt);
    expect(r.gLoad).toBeLessThan(7);
    expect(r.damaged).toBe(false);
  }
});

it.each([27, 40])(
  'allows one break only after 0.8 s over 7, with full protection at 9 (Controls %i)',
  (controls) => {
    const levels = { ...fast, controls };
    const damaged = play(20, levels, {}, 1);
    const protectedRun = play(20, { ...levels, structure: 2 }, {}, 1);
    let warningTicks = 0;
    for (let i = 0; i < 500; i++) {
      damaged.step({ ...quiet, yaw: 1 }, dt);
      protectedRun.step({ ...quiet, yaw: 1 }, dt);
      expect(protectedRun.gLoad).toBeLessThanOrEqual(9);
      expect(protectedRun.damaged).toBe(false);
      if (damaged.gLoad > 7) warningTicks++;
      else warningTicks = 0;
      expect(damaged.gLoad).toBe(Number(damaged.gLoad.toFixed(1)));
      if (damaged.damaged) break;
    }
    expect(warningTicks).toBe(48);
    expect(damaged.damaged).toBe(true);
    expect(damaged.damageAgeS).toBe(0);
    expect(damaged.engineOn).toBe(true);
    const fuel = damaged.fuelFraction;
    for (let i = 0; i < 12; i++) damaged.step({ ...quiet, throttle: 0 }, dt);
    expect(damaged.engineOn).toBe(false);
    expect(damaged.fuelFraction).toBe(fuel);
    for (let i = 0; i < 70; i++) damaged.step({ ...turn, roll: 1 }, dt);
    expect(damaged.hud().phase).toBe('damaged');
    expect(damaged.engineOn).toBe(true);
    expect(damaged.damageAgeS).toBeCloseTo(82 * dt);
    expect(damaged.fuelFraction).toBeLessThan(fuel);
    expect(Math.abs(damaged.steering.yaw)).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(damaged.steering.roll).toBeGreaterThan(0.1);
  },
);

it('starts with limited steering across all axes and unlocks them in stages', () => {
  const go = (controls: number) => play(20, { controls, structure: 1 }, { pitch: 1, yaw: 1, roll: 1 }, 45);
  const starter = go(0);
  const first = go(1);
  const second = go(14);
  const full = go(40);
  expect(starter.steering.pitch).toBeGreaterThan(0);
  expect(starter.steering.pitch).toBeLessThan(first.steering.pitch / 3);
  expect(first.steering.pitch).toBeLessThan(full.steering.pitch);
  expect(first.steering.yaw).toBeLessThan(second.steering.yaw / 3);
  expect(starter.steering.roll).toBeLessThan(second.steering.roll / 3);
  expect(first.steering.roll).toBeCloseTo(starter.steering.roll);
});

it('matches all three sandbox commands through presses, reversal and release with max controls', () => {
  const run = play(45, { controls: 40, fuel: 3, propulsion: 3, structure: 1 }, {}, 75);
  const free = createFlyingMissileState(TOMAHAWK, pose, 0);
  for (const pitch of [1, -1, 0.6, 0]) {
    for (let i = 0; i < 30; i++) {
      free.velocity.copy(run.velocity);
      free.fuelKg = TOMAHAWK.refMassKg - TOMAHAWK.dryMassKg;
      const command = { ...quiet, pitch, yaw: -pitch, roll: pitch };
      stepMissile(free, command, TOMAHAWK, world, dt);
      run.step(command, dt);
      expect(run.pitchRate).toBeCloseTo(free.bodyRates.pitch, 12);
      expect(run.yawRate).toBeCloseTo(free.bodyRates.yaw, 12);
      expect(run.rollRate).toBeCloseTo(free.bodyRates.roll, 12);
    }
  }
});

it.each([-1, 1])('keeps unrolled yaw and roll-only responses at the Play input rate (%i)', (yaw) => {
  const levels = { controls: 40, fuel: 4, propulsion: 3, structure: 1 };
  const run = play(0, levels, {}, 100);
  const straight = play(0, levels, {}, 100);
  const free = createFlyingMissileState(TOMAHAWK, pose, 0);
  let heading = 0;
  let roll = 0;
  for (let i = 0; i < 300; i++) {
    const command = i < 60 ? { ...quiet, yaw, roll: yaw } : quiet;
    free.velocity.copy(run.velocity);
    free.fuelKg = TOMAHAWK.refMassKg - TOMAHAWK.dryMassKg;
    stepMissile(free, command, TOMAHAWK, world, dt);
    heading -= free.bodyRates.yaw * dt;
    roll += free.bodyRates.roll * dt;
    run.step({ ...command, roll: 0 }, dt);
    straight.step({ ...command, yaw: 0 }, dt);
    const direction = new Vector3(0, 0, 1).applyQuaternion(run.orientation);
    expect(Math.atan2(run.velocity.x, run.velocity.z)).toBeCloseTo(heading, 9);
    expect(Math.atan2(direction.x, direction.z)).toBeCloseTo(heading, 9);
    expect(new Vector3(1, 0, 0).applyQuaternion(straight.orientation).y).toBeCloseTo(Math.sin(roll), 9);
    expect(straight.velocity.x).toBeCloseTo(0, 9);
    expect(run.velocity.length()).toBeCloseTo(straight.velocity.length(), 9);
  }
  expect(heading * yaw).toBeLessThan(-0.01);
  expect(Math.abs(run.yawRate)).toBeLessThan(1e-6);
});

it('does not drift on neutral or pull back to the pad heading after a turn', () => {
  const run = play(45, { fuel: 2 }, {}, 90);
  expect(run.position.x).toBeCloseTo(0, 10);
  for (let i = 0; i < 60; i++) run.step({ ...quiet, yaw: 1 }, dt);
  const heading = Math.atan2(run.velocity.x, run.velocity.z);
  expect(heading).toBeLessThan(0);
  for (let i = 0; i < 120; i++) run.step(quiet, dt);
  expect(Math.atan2(run.velocity.x, run.velocity.z)).toBeLessThan(heading);
});

it('samples one display time for pose, movement and the camera even on faster screens', () => {
  const run = play(35, { controls: 14 }, {}, 40);
  const before = run.velocity.clone();
  const startTime = run.ageS;
  run.step({ ...quiet, yaw: 1 }, dt);
  const frame = run.snapshot(0.4);
  expect(frame.ageS).toBeCloseTo(startTime + 0.4 * dt, 12);
  expect(frame.velocity).toEqual(before.lerp(run.velocity, 0.4));
  expect(run.snapshot(undefined).ageS).toBe(frame.ageS);
  expect(run.snapshot(1).velocity).toEqual(run.velocity);
});

it('loses the wing bonus after a single overload without switching off the engine', () => {
  const damaged = play(10, fast, { yaw: 1 }, 335);
  const intact = play(10, { ...fast, structure: 2 }, { yaw: 1 }, 335);
  expect(damaged.engineOn).toBe(true);
  expect(damaged.damageAgeS).toBeGreaterThan(0);
  // Give the intact glide the same time to settle even when the damaged run lands early.
  for (let i = 0; i < 1400; i++) {
    damaged.step(quiet, dt);
    intact.step(quiet, dt);
  }
  expect(damaged.phase).toBe('crashed');
  expect(intact.engineOn).toBe(true);
  expect(intact.position.y).toBeGreaterThan(0);
  expect(intact.velocity.y).toBeCloseTo(0, 2);
});

it('keeps horizontal momentum through depletion and traces an even arc after the last turn', () => {
  const r = play(65, { controls: 14, structure: 1 }, { yaw: 0.25 }, 241);
  expect(r.engineOn).toBe(false);
  const v = r.velocity.clone();
  expect(v.x).not.toBeCloseTo(0);
  let previous = v.y;
  for (let i = 1; i <= 60; i++) {
    r.step(quiet, dt);
    // A released turn now eases out even with an empty tank.
    expect(Math.abs(r.velocity.x / r.velocity.z - v.x / v.z)).toBeLessThan(0.025);
    expect(r.velocity.y).toBeLessThan(previous);
    expect(r.velocity.y).toBeGreaterThan(previous - 1);
    previous = r.velocity.y;
  }
  expect(r.velocity.length()).toBeLessThan(v.length());
  expect(r.velocity.length()).toBeGreaterThan(v.length() * 0.7);
});

it('lets a winged run descend gently after the tank empties, including after cutting power uphill', () => {
  const wing = play(45, { controls: 40 }, {}, 241);
  const before = wing.position.clone();
  expect(wing.engineOn).toBe(false);
  for (let i = 0; i < 120; i++) {
    const previous = wing.orientation.clone();
    wing.step(quiet, dt);
    expect(wing.orientation.angleTo(previous)).toBeLessThan(0.02);
  }
  expect(wing.position.y).toBeGreaterThan(before.y - 12);
  expect(wing.position.y).toBeLessThan(before.y - 2);
  expect(wing.distance - before.z).toBeGreaterThan(50);
  const compare = (controls: number) => {
    const run = play(55, { controls }, {}, 62);
    const initial = run.position.y;
    for (let i = 0; i < 240; i++) {
      run.step({ ...quiet, throttle: 0 }, dt);
      if (i === 29) expect(run.position.y).toBeGreaterThan(initial);
    }
    return run;
  };
  expect(compare(40).position.y).toBeGreaterThan(compare(14).position.y + 2);
  const basic = play(45, { controls: 14 });
  const upgraded = play(45, { controls: 40 });
  const angle = (run: ArcRun) => Math.abs(new Vector3(0, 0, 1).applyQuaternion(run.orientation).y);
  expect(upgraded.phase).toBe('crashed');
  expect(angle(upgraded)).toBeLessThan(angle(basic) / 2);
});

it('clips the last step at first contact instead of paying for the overshoot', () => {
  const r = play(0, {}, {}, 21);
  let before = r.position.z;
  for (let i = 0; i < 200 && r.phase !== 'crashed'; i++) {
    before = r.position.z;
    r.step({ ...quiet, throttle: 0 }, dt);
  }
  expect(r.phase).toBe('crashed');
  expect(r.position.y).toBe(0);
  expect(r.position.z).toBeGreaterThan(before);
  expect(r.position.z).toBeLessThan(before + r.velocity.z * dt);
  expect(r.snapshot(0).position.equals(r.position)).toBe(true);
});

it('aligns both snapshots at rest, then eases out along the displayed direction without a jump', () => {
  const r = play(20, {}, { launch: false }, 1);
  for (const a of [0, 20, 45, 85]) {
    r.aim(a);
    const up = Math.sin((a * Math.PI) / 180);
    for (const blend of [0, 0.3, 1]) {
      const o = r.snapshot(blend).orientation;
      expect(new Vector3(0, 0, 1).applyQuaternion(o).y).toBeCloseTo(up, 4);
    }
    expect(r.distance).toBe(0);
  }
  r.step(start, dt);
  r.step(quiet, dt);
  expect(r.velocity.length()).toBeLessThan(4);
  expect(r.velocity.length()).toBeGreaterThan(0);
  expect(r.position.distanceTo(pose.position)).toBeLessThan(0.08);
});

it('lets go of power without spending charge or losing all momentum and can power up again', () => {
  const r = play(45, {}, {}, 60);
  const fuel = r.fuelFraction;
  const v = r.velocity.clone();
  for (let i = 0; i < 18; i++) r.step({ ...quiet, throttle: 0 }, dt);
  expect(r.engineOn).toBe(false);
  expect(r.fuelFraction).toBe(fuel);
  expect(r.velocity.z).toBeGreaterThan(0.8 * v.z);
  expect(r.velocity.y).toBeLessThan(v.y);
  r.step(quiet, dt);
  expect(r.engineOn).toBe(true);
  expect(r.fuelFraction).toBeLessThan(fuel);
});

it('continues falling after fuel exhaustion until actual contact even on a lower course', () => {
  const r = new ArcRun(
    { ...world, groundHeightAt: () => -70, seaLevel: -90 },
    pad,
    DEFAULT_CAREER.levels,
    45,
    pose,
  );
  let coast = false;
  for (let i = 0; i < 1200 && r.phase !== 'crashed'; i++) {
    r.step(start, dt);
    if (r.phase === 'coast') coast = true;
  }
  expect(coast).toBe(true);
  expect(r.phase).toBe('crashed');
  expect(r.position.y).toBeCloseTo(-70, 4);
  expect(r.hud().altitudeM).toBeCloseTo(0);
});

it('finishes on water contact rather than flying under it', () => {
  const r = new ArcRun(
    { ...world, groundHeightAt: () => -20, seaLevel: -5 },
    pad,
    DEFAULT_CAREER.levels,
    20,
    pose,
  );
  for (let i = 0; i < 800 && r.phase !== 'crashed'; i++) r.step(start, dt);
  expect(r.cause).toBe('water');
  expect(r.position.y).toBeCloseTo(-5, 4);
});

it('cannot climb forever by holding an upgraded input after exhaustion', () => {
  const run = play(45, { structure: 1, controls: 14 }, { pitch: 1 });
  expect(run.phase).toBe('crashed');
  expect(run.fuelFraction).toBe(0);
  expect(run.hud().altitudeM).toBe(0);
});
it('stays at the start without any power', () => {
  const r = play(45, {}, { throttle: 0 }, 60);
  expect(r.phase).toBe('prelaunch');
  expect(r.step(start, dt)).toBe('launched');
});

it('only eases into level glide when the starting climb ends and falls once charge runs out', () => {
  const normal = play(45, { controls: 14 }, {}, 60);
  const upgraded = play(45, { controls: 40 }, {}, 60);
  expect(upgraded.position.y).toBeCloseTo(normal.position.y);
  const level = play(45, { controls: 40 }, {}, 222);
  expect(level.velocity.y).toBeGreaterThanOrEqual(-0.01);
  expect(level.engineOn).toBe(true);
  const coast = play(45, { controls: 40 }, {}, 260);
  expect(coast.velocity.y).toBeLessThan(0);
  expect(coast.engineOn).toBe(false);
});

it('drops to the surface even if power is cut a tick after launch', () => {
  const run = play(20, {}, {}, 2);
  for (let i = 0; i < 360 && run.phase !== 'crashed'; i++) run.step({ ...quiet, throttle: 0 }, dt);
  expect(run.phase).toBe('crashed');
  expect(run.cause).toBe('ground');
});
it('slows down on a partial speed release as well as a high-speed release', () => {
  const run = play(20, { propulsion: 40 }, {}, 60);
  const v = run.velocity.length();
  for (let i = 0; i < 15; i++) run.step({ ...quiet, throttle: 0 }, dt);
  expect(run.velocity.length()).toBeLessThan(v);
});

it('balances a partial speed at the middle of the input range with a level wing', () => {
  const r = play(0, { fuel: 40, controls: 40, propulsion: 40, structure: 2 }, {}, 61);
  const speed = r.velocity.length();
  expect(speed).toBeLessThan(180);
  for (const throttle of [0.48, 0.5, 0.52]) {
    for (let i = 0; i < 30; i++) r.step({ ...quiet, throttle }, dt);
    expect(r.velocity.length()).toBeCloseTo(speed, 7);
    expect(r.velocity.y).toBeCloseTo(0, 6);
  }
});
