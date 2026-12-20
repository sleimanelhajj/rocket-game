import { Quaternion, Vector3 } from 'three';
import { DEFAULT_CAREER } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import { NEUTRAL_CONTROLS } from '@/core';
import { ArcRun } from './arc-run';
import { createBaseDefence } from './base-defence';

const site = (id: number) => {
  const spec = TARGETS.find((t) => t.id === id)!;
  return { ...spec, x: spec.east, y: 0, z: spec.north, range: Math.hypot(spec.east, spec.north) };
};
const near = new Vector3(0, 700, 2000);
const neutral = { pitch: 0, yaw: 0 };
const hard = { pitch: 0, yaw: 1 };
const tick = 1 / 60;

describe('base defence', () => {
  it('ignores every unrelated objective and empty flights', () => {
    for (const t of [
      undefined,
      ...TARGETS.filter((t) => ![5, 20, 7, 44, 39, 28, 43].includes(t.id)).map((t) => site(t.id)),
    ]) {
      const game = createBaseDefence(t);
      expect(game.target).toBeUndefined();
      expect(game.step(near, 700, neutral, 5)).toBe(false);
      expect(game.phase).toBe('idle');
    }
  });

  it.each([249, 1801])('clears once outside the band at scan completion (%i)', (height) => {
    const game = createBaseDefence(site(7));
    game.step(new Vector3(), 700, neutral, tick);
    expect(game.phase).toBe('idle');
    game.step(near, 700, neutral, tick);
    expect(game.phase).toBe('scan');
    game.step(near, height, neutral, 1.8);
    expect(game.phase).toBe('clear');
    expect(game.step(near, 700, neutral, 10)).toBe(false);
    expect(game.phase).toBe('clear');
  });

  it.each([250, 1800])('gives the full warning and catches only once at the band edge (%i)', (height) => {
    const game = createBaseDefence(site(43));
    const p = new Vector3(650, 700, 5000);
    game.step(p, 0, hard, tick);
    for (let i = 0; i < 108; i++) expect(game.step(p, height, hard, tick)).toBe(false);
    expect(game.phase).toBe('incoming');
    expect(game.dodge).toBe(0);
    for (let i = 0; i < 143; i++) expect(game.step(p, 2200, neutral, tick)).toBe(false);
    expect(game.progress).toBeCloseTo(143 / 144);
    expect(game.step(p, 2200, neutral, tick)).toBe(true);
    expect(game.phase).toBe('hit');
    expect(game.progress).toBe(1);
    expect(game.step(p, 700, neutral, tick)).toBe(false);
  });

  it('needs a sustained direction after the cue and preserves the escape point', () => {
    const game = createBaseDefence(site(7));
    const move = (yaw: number, dt: number) => game.step(near, 700, { pitch: 0, yaw }, dt);
    move(0, tick);
    move(0, 1.8);
    move(0.64, 0.3);
    expect(game.dodge).toBe(0);
    move(1, 0.12);
    move(-1, 0.12);
    move(-1, 0);
    expect(game.dodge).toBeCloseTo(0.12 / 0.23);
    move(0, tick);
    expect(game.dodge).toBe(0);
    move(-1, 0.23);
    expect(game.phase).toBe('evaded');
    expect(game.dodge).toBe(1);
    const escaped = game.progress;
    move(0, 0.3);
    expect(game.evadedProgress).toBeCloseTo(0.5);
    expect(move(0, 3)).toBe(false);
    expect(game.evadedProgress).toBe(1);
    expect(game.progress).toBe(escaped);
  });

  it('recognizes a continuous pitch hold even with a stronger yaw input and a tied deadline', () => {
    const game = createBaseDefence(site(7));
    game.step(near, 700, neutral, tick);
    game.step(near, 700, neutral, 1.8);
    game.step(near, 700, neutral, 2.17);
    game.step(near, 700, { pitch: 0.8, yaw: 0 }, 0.12);
    expect(game.step(near, 700, { pitch: 0.8, yaw: 1 }, 0.11)).toBe(false);
    expect(game.phase).toBe('evaded');
  });

  it('leaves time for the fastest hull to react and turn before reaching the hangar', () => {
    const pad = { x: 0, z: 0, heightM: 0 };
    const world = {
      launchPad: pad,
      defendedSite: site(7),
      seaLevel: -1,
      halfExtent: 20000,
      groundHeightAt: () => 0,
    };
    const levels = { ...DEFAULT_CAREER.levels, fuel: 40, propulsion: 40, controls: 40, structure: 2 };
    const run = new ArcRun(
      world,
      pad,
      levels,
      20,
      { position: new Vector3(0, 5, 0), orientation: new Quaternion() },
      false,
      4,
    );
    const game = run.defence;
    let cue = 0;
    run.step({ ...NEUTRAL_CONTROLS, launch: true }, tick);
    while (run.phase !== 'crashed' && run.distance < 8000 && run.ageS < 12) {
      if (game.phase === 'incoming') cue += tick;
      run.step({ ...NEUTRAL_CONTROLS, yaw: cue >= 1.95 ? 1 : 0 }, tick);
      if (game.phase === 'evaded') break;
    }
    expect(game.phase).toBe('evaded');
    expect(Math.abs(run.position.x)).toBeGreaterThan(10);
    expect(run.distance).toBeLessThan(8000);
  });
});

it.each([5, 20, 7, 44, 39, 28, 43])('binds the full encounter to the selected objective %i', (id) => {
  const target = site(id);
  const game = createBaseDefence(target);
  expect(game.target).toBe(target);
  const p = new Vector3(target.x, 700, target.z - Math.min(target.range * 0.85, 7200) - 1);
  game.step(p, 700, neutral, tick);
  expect(game.phase).toBe('idle');
  p.z += 2;
  game.step(p, 700, neutral, tick);
  expect(game.phase).toBe('scan');
  game.step(p, 700, neutral, 1.1);
  expect(game.phase).toBe('scan');
  game.step(p, 700, neutral, 0.7);
  expect(game.phase).toBe('incoming');
  game.step(p, 700, hard, 0.23);
  expect(game.phase).toBe('evaded');
});

it('accepts a hard hold with broken steering surfaces without restoring turn speed', () => {
  const target = { ...site(7), z: 40000, range: 40000 };
  const world = { defendedSite: target, seaLevel: -1, halfExtent: 100000, groundHeightAt: () => 0 };
  const levels = { ...DEFAULT_CAREER.levels, fuel: 40, propulsion: 40, controls: 40, structure: 1 };
  const run = new ArcRun(world, { x: 0, z: 0, heightM: 0 }, levels, 20, {
    position: new Vector3(0, 4, 0),
    orientation: new Quaternion(),
  });
  run.step({ ...NEUTRAL_CONTROLS, launch: true }, tick);
  run.position.y = 5000;
  const turn = { ...NEUTRAL_CONTROLS, yaw: 1 };
  for (let i = 0; i < 500 && !run.damaged; i++) run.step(turn, tick);
  expect(run.damaged).toBe(true);
  run.position.set(0, 700, target.z - 5000);
  for (let i = 0; i < 120; i++) run.step(NEUTRAL_CONTROLS, tick);
  expect(run.defence.phase).toBe('incoming');
  for (let i = 0; i < 30; i++) run.step(turn, tick);
  expect(Math.abs(run.steering.yaw)).toBeLessThanOrEqual(0.2 + 1e-9);
  expect(run.defence.phase).toBe('evaded');
});
