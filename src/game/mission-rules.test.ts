// @vitest-environment jsdom
import { TRACKS } from '@/config/career';
import { MAX_LEVEL } from '@/config/progression';
import { TARGETS } from '@/config/target-course';
import { NEUTRAL_CONTROLS } from '@/core';
import { buildingKey, RUBBLE_HEIGHT } from '@/sim/world/building-damage';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';

function start(id: number, neighbours = [130, -180], preceding = false) {
  localStorage.clear();
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({
      version: 4,
      vehicle: 4,
      levels: Object.fromEntries(TRACKS.map((track) => [track, MAX_LEVEL])),
    }),
  );
  const target = { ...TARGETS.find((t) => t.id === id)!, x: 0, y: 0, z: -1000, range: 1000 };
  const city = {
    name: 'Test district',
    x: 0,
    z: target.z,
    radius: 300,
    roads: [],
    walkers: [],
    objects: [0, ...neighbours].map((x) => ({
      x,
      y: 0,
      z: target.z,
      yaw: 0,
      model: x !== 0 ? 'Offices' : id === 20 ? 'Pinnacle' : id === 40 ? 'Apartments' : 'Offices',
    })),
  };
  const world = {
    source: 'authored',
    groundHeightAt: () => 0,
    seaLevel: -1,
    halfExtent: 40000,
    launchPad: { x: 0, z: 0, heightM: 0 },
    targets: preceding
      ? [{ ...target, ...TARGETS.find((t) => t.id === 18)!, z: -400, range: 400 }, target]
      : [target],
    cities: [city],
  };
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  function impact(x: number, y: number, z = target.z) {
    session.view.launch();
    session.step(NEUTRAL_CONTROLS, 1 / 60);
    session.run.position.set(x, y, z);
    expect(session.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
  }
  function retry() {
    for (let i = 0; i < 170; i++) session.presentationDelta(1 / 30, true);
    expect(ui.screen.value).toBe('crashed');
    ui.restart();
  }
  return { session, target, impact, retry };
}

it('shows the next protection rule immediately after clearing a regular site', ({ onTestFinished }) => {
  const { session, impact } = start(12, [130], true);
  onTestFinished(session.dispose);
  expect(session.view.protecting?.value).toBe(false);
  impact(0, 1, -400);
  expect(session.view.targets[0]?.id).toBe(12);
  expect(session.view.protecting?.value).toBe(true);
});

it.for([12, 24])(
  'withholds mission %i when the protected building collapses and marks a survivor on retry',
  (id, { onTestFinished }) => {
    const { session: s, target, impact, retry } = start(id);
    onTestFinished(s.dispose);
    const first = buildingKey(130, target.z);
    const next = buildingKey(-180, target.z);
    expect(s.landmark.value?.key).toBe(first);
    // A blast between the objective and its neighbour brings down both.
    impact(60, -1);
    expect(s.run.hit?.id).toBe(id);
    expect(s.damage.value.get(first)?.full).toBe(true);
    expect(s.view.outcome?.value).toBe('protect');
    expect(s.view.hit.value).toBeNull();
    expect(s.completedIds.value).not.toContain(id);
    expect(s.view.targetBonus.value).toBe(0);
    expect(s.view.earned.value).toBeGreaterThan(0);
    retry();
    expect(s.landmark.value?.key).toBe(next);
    expect(s.damage.value.get(first)?.full).toBe(true);
    impact(0, 1);
    expect(s.damage.value.get(next)?.full).not.toBe(true);
    expect(s.view.hit.value?.id).toBe(id);
    expect(s.completedIds.value).toContain(id);
    expect(s.view.targetBonus.value).toBe(target.reward);
  },
);

it.for([20, 40])(
  'requires direct contact with mission %i even after splash reduces it to rubble',
  (id, { onTestFinished }) => {
    const { session: s, target, impact, retry } = start(id);
    onTestFinished(s.dispose);
    impact(30, -1);
    expect(s.run.hit?.id).toBe(id);
    expect(s.run.directHit).toBe(false);
    expect(s.view.outcome?.value).toBe('direct');
    expect(s.view.hit.value).toBeNull();
    expect(s.completedIds.value).not.toContain(id);
    expect(s.view.targetBonus.value).toBe(0);
    retry();
    expect(s.view.targets[0]?.size[1]).toBe(RUBBLE_HEIGHT);
    impact(0, 1);
    expect(s.run.directHit).toBe(true);
    expect(s.view.hit.value?.id).toBe(id);
    expect(s.completedIds.value).toContain(id);
    expect(s.view.targetBonus.value).toBe(target.reward);
  },
);

it('reports the protected collapse even when the blast misses the objective', ({ onTestFinished }) => {
  const { session: s, target, impact } = start(12, [270]);
  onTestFinished(s.dispose);
  impact(270, 1);
  expect(s.run.hit).toBeNull();
  expect(s.damage.value.get(buildingKey(270, target.z))?.full).toBe(true);
  expect(s.view.outcome?.value).toBe('protect');
});
