import { Quaternion, Vector3 } from 'three';
import { NEUTRAL_CONTROLS as quiet, RAD2DEG } from '@/core';
import { DEFAULT_CAREER } from '@/config/career';
import { CONTROLS_CONFIG } from '@/config/controls';
import { mouseAim, stepMouseStick } from '@/input/mapping/mouse-mapping';
import { ArcRun } from '@/sim/arc-run';

it.each([0, 1, 2, 3, 4])('turns promptly and reverses smoothly at speed on vehicle %i', (vehicle) => {
  const world = { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 100000 };
  const pad = { x: 0, z: 0, heightM: 0 };
  const pose = { position: new Vector3(0, 4, 0), orientation: new Quaternion() };
  const levels = { ...DEFAULT_CAREER.levels, fuel: 40, propulsion: 40, controls: 40, structure: 1 };
  // Keep all five practice hulls powered through the cruise-speed warm-up and reversal.
  const run = new ArcRun(world, pad, levels, 0, pose, true, vehicle);
  const dt = 1 / 60;
  for (let i = 0; i < 1000; i++) run.step({ ...quiet, launch: true }, dt);
  expect(run.phase).toBe('cruise');
  expect(run.velocity.length()).toBeGreaterThan(950);
  const { sensitivity, radiusFraction } = CONTROLS_CONFIG.mouse;
  const canvas = { left: 0, top: 0, width: 1600, height: 900 };
  let stick = { x: 0, y: 0 };
  function steer(offset: number) {
    const aim = mouseAim(800 + offset * 900 * radiusFraction, 450, canvas, sensitivity);
    stick = stepMouseStick(stick, aim, dt);
    run.step(run.horizonControls({ ...quiet, yaw: stick.x }), dt);
  }
  const initial = run.velocity.clone();
  steer(0.6);
  expect(run.yawRate).toBeGreaterThan(0);
  expect(run.yawRate).toBeLessThan(0.1);
  for (let i = 1; i < 30; i++) steer(0.6);
  const degrees = run.velocity.angleTo(initial) * RAD2DEG;
  const offset = run.position.x;
  for (let i = 0; i < 60; i++) steer(0.6);
  const load = run.gLoad;
  let ticks = 0;
  while (run.yawRate > 0 && ticks < 30) {
    steer(-0.6);
    ticks++;
  }
  expect(degrees).toBeGreaterThan(10);
  expect(offset).toBeLessThan(-35);
  expect(load).toBeLessThan(7);
  expect(run.damaged).toBe(false);
  expect(ticks).toBeLessThanOrEqual(6);
});

it.each([0, 1, 2, 3, 4])(
  'reverses a starter mouse turn promptly and compensates bank on vehicle %i',
  (vehicle) => {
    const world = { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 100000 };
    const pad = { x: 0, z: 0, heightM: 0 };
    const pose = { position: new Vector3(0, 400, 0), orientation: new Quaternion() };
    const run = new ArcRun(world, pad, DEFAULT_CAREER.levels, 0, pose, true, vehicle);
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) run.step({ ...quiet, launch: true }, dt);
    let stick = { x: 0, y: 0 };
    const turn = (x: number) => {
      stick = stepMouseStick(stick, { x, y: 0 }, dt);
      run.step(run.horizonControls({ ...quiet, yaw: stick.x }), dt);
    };
    for (let i = 0; i < 30; i++) turn(0.5);
    expect(run.yawRate).toBeGreaterThan(0.13);
    for (let i = 0; i < 6; i++) turn(-0.5);
    expect(run.yawRate).toBeLessThan(0);
    run.orientation.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
    const right = run.horizonControls({ ...quiet, yaw: 1 });
    expect(right.pitch).toBeCloseTo(1);
    expect(right.yaw).toBeCloseTo(0);
  },
);
