// @vitest-environment jsdom
import { TARGETS } from '@/config/target-course';
import { payout } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { createCareerStore } from './career';

function setup() {
  localStorage.clear();
  const ui = createUiStateStore();
  const session = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 12000,
      launchPad: { x: 0, z: 0, heightM: 0 },
      targets: TARGETS.slice(0, 3).map((t) => ({
        ...t,
        x: t.east,
        y: 0,
        z: -t.north,
        range: Math.hypot(t.east, t.north),
      })),
    },
    ui,
  );
  ui.openGarage();
  function fly() {
    session.view.launch();
    for (let i = 0; i < 1200 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(session.run.phase).toBe('crashed');
  }
  return { session, ui, fly, view: session.view };
}
it('awards a starter crossing, adds it to normal pay and starts a fresh route on retry', () => {
  const { session, ui, fly, view } = setup();
  ui.play();
  const course = session.rings;
  expect(course?.rings.length).toBeGreaterThanOrEqual(2);
  fly();
  const rings = view.ringBonus!.value;
  expect(rings).toBeGreaterThanOrEqual(10);
  expect(rings % 10).toBe(0);
  expect(view.earned.value).toBe(
    payout(view.distance.value, view.career.value) + view.targetBonus.value + rings,
  );
  expect(createCareerStore().career.peek().cash).toBe(view.earned.value);
  expect(session.rings).toBe(course);
  for (let i = 0; i < 240; i++) session.presentationDelta(1 / 60, true);
  ui.restart();
  expect(view.ringBonus!.value).toBe(0);
  expect(session.rings).not.toBe(course);
  session.dispose();
});
it('takes the selected practice route and never banks its rings', () => {
  const { session, ui, fly, view } = setup();
  view.setTestUpgrades(true);
  ui.play();
  view.selectTarget(2);
  expect(session.rings?.dx).toBeGreaterThan(0);
  view.selectTarget(0);
  expect(session.rings?.dx).toBeCloseTo(0);
  fly();
  expect(view.earned.value).toBe(0);
  expect(view.ringBonus!.value).toBe(0);
  expect(createCareerStore().career.peek().cash).toBe(0);
  session.dispose();
});
it('retains the completed route for replay when the garage rebuilds the next launch', () => {
  const { session, ui, fly } = setup();
  ui.play();
  const first = session.rings;
  expect(first).toBeDefined();
  fly();
  for (let i = 0; i < 240; i++) session.presentationDelta(1 / 60, true);
  ui.openGarage();
  expect(session.rings).not.toBe(first);
  expect(session.replayRings).toBe(first);
  ui.play();
  expect(session.replayRings).toBeUndefined();
  session.dispose();
});
