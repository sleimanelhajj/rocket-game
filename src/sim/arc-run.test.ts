import { Quaternion, Vector3 } from 'three';
import { NEUTRAL_CONTROLS as quiet, type ControlState } from '@/core';
import { DEFAULT_CAREER } from '@/config/career';
import { TOMAHAWK } from '@/config/missiles';
import { createFlyingMissileState, stepMissile } from './missile';
import { ArcRun } from './arc-run';

const world = { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 5000 };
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
it('ranges around 100 then 200 on the flat course, with shorter default runs', () => {
  expect(play().distance).toBeGreaterThan(96);
  expect(play().distance).toBeLessThan(104);
  expect(play(45, { fuel: 1 }).distance).toBeCloseTo(200, -1);
  // The default takes a shorter, shallower route without constraining it to a scripted height.
  expect(play(20).distance).toBeLessThan(play().distance * 0.85);
  expect(play(20, { structure: 1 }, { pitch: 1 }).distance).toBeGreaterThan(play(20).distance);
  expect(play(45, { propulsion: 1 }).distance).toBeGreaterThan(115);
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
  expect(coast.position.y).toBeLessThan(full.position.y);
});
it('unlocks pitch, stronger cross-lane steering, then level gliding', () => {
  const go = (controls: number, pitch = 1) => play(20, { controls, structure: 1 }, { pitch, yaw: 1 }, 60);
  const gain = (controls: number) => go(controls).position.y - go(controls, 0).position.y;
  expect(gain(0)).toBeGreaterThan(0);
  expect(gain(1)).toBeGreaterThan(gain(0) * 4);
  expect(Math.abs(go(2).position.x)).toBeGreaterThan(Math.abs(go(1).position.x) * 2);
  expect(play(0, {}, {}, 60).position.y).toBeLessThan(4);
  expect(play(0, { controls: 3 }, {}, 180).position.y).toBeCloseTo(4);
  expect(play(0, { controls: 3 }).phase).toBe('crashed');
});

const fast = { fuel: 3, propulsion: 3, controls: 3 };
const turn = { ...start, pitch: -1, yaw: 1 };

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

it('keeps slow steering and a barely turning starter safe regardless of held keys', () => {
  const slow = play(20, { controls: 3 }, turn, 90);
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
  const oneAxis = play(20, fast, { yaw: 1 }, 100);
  expect(oneAxis.gLoad).toBeGreaterThan(gentle.gLoad);
  expect(oneAxis.gLoad).toBeLessThanOrEqual(7);
  expect(oneAxis.damaged).toBe(false);
});

it('uses actual pace and visible turning for the score, with no load from roll or coasting', () => {
  const score = (propulsion: number, roll = 0) =>
    play(20, { ...fast, propulsion, structure: 1 }, { ...turn, roll }, 80).gLoad;
  expect(score(1)).toBeLessThan(score(2));
  expect(score(2)).toBeLessThan(score(3));
  expect(score(3)).toBe(score(3, 1));
  expect(score(3)).toBe(9);
  const coast = play(20, fast, turn, 44);
  expect(coast.gLoad).toBeGreaterThan(7);
  coast.step({ ...turn, throttle: 0 }, dt);
  expect(coast.gLoad).toBe(1);
  expect(coast.damaged).toBe(false);
});

it('does not invent a turn when the visible heading stays straight despite an input', () => {
  const r = play(0, { ...fast, structure: 1 }, { pitch: 1 }, 210);
  expect(r.gLoad).toBe(1);
});

it('clears a high-speed warning between short bursts', () => {
  const r = play(20, fast, {}, 32);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 38; j++) r.step(turn, dt);
    expect(r.gLoad).toBeGreaterThan(7);
    for (let j = 0; j < 36; j++) r.step(quiet, dt);
    expect(r.gLoad).toBeLessThan(7);
    expect(r.damaged).toBe(false);
  }
});

it.each([2, 3])(
  'allows one break only after 0.8 s over 7, with full protection at 9 (Controls %i)',
  (controls) => {
    const levels = { ...fast, controls };
    const damaged = play(20, levels, {}, 1);
    const protectedRun = play(20, { ...levels, structure: 1 }, {}, 1);
    let warningTicks = 0;
    for (let i = 0; i < 150; i++) {
      damaged.step(turn, dt);
      protectedRun.step(turn, dt);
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
    expect(damaged.steering.yaw).toBeCloseTo(0.2, 2);
    expect(damaged.steering.roll).toBeCloseTo(0.2, 2);
  },
);

it('starts with limited steering across all axes and unlocks them in stages', () => {
  const go = (controls: number) => play(20, { controls, structure: 1 }, { pitch: 1, yaw: 1, roll: 1 }, 45);
  const starter = go(0);
  const first = go(1);
  const second = go(2);
  const full = go(3);
  expect(starter.steering.pitch).toBeGreaterThan(0);
  expect(starter.steering.pitch).toBeLessThan(first.steering.pitch / 3);
  expect(first.steering.pitch).toBeLessThan(full.steering.pitch);
  expect(first.steering.yaw).toBeLessThan(second.steering.yaw / 3);
  expect(starter.steering.roll).toBeLessThan(second.steering.roll / 3);
  expect(first.steering.roll).toBeCloseTo(starter.steering.roll);
});

it('matches all three sandbox commands through presses, reversal and release with max controls', () => {
  const run = play(45, { controls: 3, fuel: 3, propulsion: 3, structure: 1 }, {}, 75);
  const free = createFlyingMissileState(TOMAHAWK, pose, 0);
  for (const pitch of [1, -1, 0.6, 0]) {
    for (let i = 0; i < 30; i++) {
      free.velocity.copy(run.velocity);
      free.fuelKg = run.fuelFraction * TOMAHAWK.fuelMaxKg;
      const command = { ...quiet, pitch, yaw: -pitch, roll: pitch };
      stepMissile(free, command, TOMAHAWK, world, dt);
      run.step(command, dt);
      expect(run.pitchRate).toBeCloseTo(free.bodyRates.pitch, 12);
      expect(run.yawRate).toBeCloseTo(free.bodyRates.yaw, 12);
      expect(run.rollRate).toBeCloseTo(free.bodyRates.roll, 12);
    }
  }
});

it.each([-1, 1])('turns progressively at the Play input rate and holds the new heading (%i)', (yaw) => {
  const levels = { controls: 3, fuel: 3, propulsion: 3, structure: 1 };
  const run = play(0, levels, {}, 100);
  const straight = play(0, levels, {}, 100);
  const free = createFlyingMissileState(TOMAHAWK, pose, 0);
  let heading = 0;
  let roll = 0;
  for (let i = 0; i < 300; i++) {
    const command = i < 60 ? { ...quiet, yaw, roll: yaw } : quiet;
    free.velocity.copy(run.velocity);
    free.fuelKg = run.fuelFraction * TOMAHAWK.fuelMaxKg;
    stepMissile(free, command, TOMAHAWK, world, dt);
    heading -= free.bodyRates.yaw * dt;
    roll += free.bodyRates.roll * dt;
    run.step(command, dt);
    straight.step(quiet, dt);
    const direction = new Vector3(0, 0, 1).applyQuaternion(run.orientation);
    expect(Math.atan2(run.velocity.x, run.velocity.z)).toBeCloseTo(heading, 9);
    expect(Math.atan2(direction.x, direction.z)).toBeCloseTo(heading, 9);
    expect(new Vector3(1, 0, 0).applyQuaternion(run.orientation).y).toBeCloseTo(Math.sin(roll), 9);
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
  const run = play(35, { controls: 2 }, {}, 40);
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
  const damaged = play(20, fast, turn, 112);
  const intact = play(20, { ...fast, structure: 1 }, turn, 112);
  expect(damaged.engineOn).toBe(true);
  expect(damaged.damageAgeS).toBeGreaterThan(0);
  // Compare after the crest. Loss of control also changes the height at release.
  for (let i = 0; i < 750 && damaged.phase !== 'crashed'; i++) {
    damaged.step(quiet, dt);
    intact.step(quiet, dt);
  }
  expect(damaged.phase).toBe('crashed');
  expect(intact.engineOn).toBe(true);
  expect(intact.position.y).toBeGreaterThan(0);
  expect(intact.velocity.y).toBeCloseTo(0, 2);
});

it('keeps horizontal momentum through depletion and traces an even arc after the last turn', () => {
  const r = play(65, { controls: 2, structure: 1 }, { yaw: 0.25 }, 241);
  expect(r.engineOn).toBe(false);
  const v = r.velocity.clone();
  const p = r.position.clone();
  expect(v.x).not.toBeCloseTo(0);
  for (let i = 1; i <= 60; i++) {
    r.step(quiet, dt);
    const t = i * dt;
    expect(r.position.x).toBeCloseTo(p.x + v.x * t, 5);
    expect(r.position.z).toBeCloseTo(p.z + v.z * t, 5);
    expect(r.position.y).toBeCloseTo(p.y + v.y * t - 5 * t * t, 4);
  }
});

it('lets a winged run descend gently after the tank empties, including after cutting power uphill', () => {
  const wing = play(45, { controls: 3 }, {}, 241);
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
  expect(compare(3).position.y).toBeGreaterThan(compare(2).position.y + 5);
  const basic = play(45, { controls: 2 });
  const upgraded = play(45, { controls: 3 });
  const angle = (run: ArcRun) => Math.abs(new Vector3(0, 0, 1).applyQuaternion(run.orientation).y);
  expect(upgraded.phase).toBe('crashed');
  expect(angle(upgraded)).toBeLessThan(angle(basic) / 2);
});

it('clips the last step at first contact instead of paying for the overshoot', () => {
  const r = play(0, {}, {}, 21);
  const before = r.position.clone();
  const vy = r.velocity.y;
  const timeToGround = (vy + Math.sqrt(vy * vy + 20 * before.y)) / 10;
  for (let i = 0; i < 120 && r.phase !== 'crashed'; i++) r.step({ ...quiet, throttle: 0 }, dt);
  expect(r.position.z).toBeCloseTo(before.z + r.velocity.z * timeToGround, 2);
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
  const run = play(45, { structure: 1, controls: 2 }, { pitch: 1 });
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
  const normal = play(45, { controls: 2 }, {}, 60);
  const upgraded = play(45, { controls: 3 }, {}, 60);
  expect(upgraded.position.y).toBeCloseTo(normal.position.y);
  const level = play(45, { controls: 3 }, {}, 222);
  expect(level.velocity.y).toBeCloseTo(0, 1);
  expect(level.engineOn).toBe(true);
  const coast = play(45, { controls: 3 }, {}, 260);
  expect(coast.velocity.y).toBeLessThan(0);
  expect(coast.engineOn).toBe(false);
});
