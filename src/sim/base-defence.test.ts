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
      ...TARGETS.filter((t) => ![7, 44, 43].includes(t.id)).map((t) => site(t.id)),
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
    game.step(near, height, neutral, 1.1);
    expect(game.phase).toBe('clear');
    expect(game.step(near, 700, neutral, 10)).toBe(false);
    expect(game.phase).toBe('clear');
  });

  it.each([250, 1800])('gives the full warning and catches only once at the band edge (%i)', (height) => {
    const game = createBaseDefence(site(43));
    const p = new Vector3(650, 700, 5000);
    game.step(p, 0, hard, tick);
    for (let i = 0; i < 66; i++) expect(game.step(p, height, hard, tick)).toBe(false);
    expect(game.phase).toBe('incoming');
    expect(game.dodge).toBe(0);
    for (let i = 0; i < 107; i++) expect(game.step(p, 2200, neutral, tick)).toBe(false);
    expect(game.progress).toBeCloseTo(107 / 108);
    expect(game.step(p, 2200, neutral, tick)).toBe(true);
    expect(game.phase).toBe('hit');
    expect(game.progress).toBe(1);
    expect(game.step(p, 700, neutral, tick)).toBe(false);
  });

  it('needs a sustained direction after the cue and preserves the escape point', () => {
    const game = createBaseDefence(site(7));
    const move = (yaw: number, dt: number) => game.step(near, 700, { pitch: 0, yaw }, dt);
    move(0, tick);
    move(0, 1.1);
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
    game.step(near, 700, neutral, 1.1);
    game.step(near, 700, neutral, 1.57);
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
      run.step({ ...NEUTRAL_CONTROLS, yaw: cue >= 1.35 ? 1 : 0 }, tick);
      if (game.phase === 'evaded') break;
    }
    expect(game.phase).toBe('evaded');
    expect(Math.abs(run.position.x)).toBeGreaterThan(10);
    expect(run.distance).toBeLessThan(8000);
  });
});

it.each([7, 44])('binds the full encounter to the selected hangar %i', (id) => {
  const target = site(id);
  const game = createBaseDefence(target);
  expect(game.target).toBe(target);
  game.step(near, 700, neutral, tick);
  expect(game.phase).toBe('scan');
  game.step(near, 700, neutral, 1.1);
  expect(game.phase).toBe('incoming');
  game.step(near, 700, hard, 0.23);
  expect(game.phase).toBe('evaded');
});
