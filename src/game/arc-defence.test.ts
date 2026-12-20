// @vitest-environment jsdom
import { TARGETS } from '@/config/target-course';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { STORAGE_KEY, VERSION } from './campaign-save';

function setup(ids: number[], completedIds: number[] = []) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_CAREER, version: VERSION, completedIds }));
  const ui = createUiStateStore();
  const session = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 100000,
      launchPad: { x: 0, z: 1000, heightM: 700 },
      targets: ids.map((id) => ({ ...TARGETS.find((t) => t.id === id)!, x: 0, y: 0, z: 5000, range: 5000 })),
    },
    ui,
  );
  ui.openGarage();
  function ticks(count: number) {
    for (let i = 0; i < count; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  }
  function launch() {
    session.view.launch();
    ticks(2);
  }
  return { ui, session, view: session.view, ticks, launch };
}

afterEach(() => localStorage.clear());

it('lets starter controls evade with a sustained full stick input', () => {
  const { ui, session, view, ticks, launch } = setup([7]);
  ui.play();
  launch();
  ticks(110);
  expect(view.defence?.value).toBe('incoming');
  for (let i = 0; i < 40; i++) session.step({ ...NEUTRAL_CONTROLS, yaw: 1 }, 1 / 60);
  expect(view.defence?.value).toBe('evaded');
  expect(session.run.phase).not.toBe('crashed');
  ui.pause();
  ticks(100);
  ui.resume();
  ticks(50);
  expect(view.defence?.value).toBe('evaded');
  ticks(40);
  expect(view.defence?.value).toBe('idle');
  expect(session.run.defence.phase).toBe('evaded');
  session.dispose();
});

it('settles a defence catch above ground, pays only distance and resets the challenge on retry', () => {
  const { ui, session, view, ticks, launch } = setup([7]);
  ui.play();
  launch();
  expect(view.defence?.value).toBe('scan');
  ui.pause();
  ticks(190);
  expect(view.defence?.value).toBe('scan');
  ui.resume();
  ticks(110);
  expect(view.defence?.value).toBe('incoming');
  ticks(150);
  expect(view.defence?.value).toBe('hit');
  expect(session.run.cause).toBe('defence');
  expect(session.run.altitudeM).toBeGreaterThan(0);
  expect(session.run.hit).toBeNull();
  expect(session.run.intercepted).toBe(false);
  expect(session.damage.value.size).toBe(0);
  expect(session.treeStrikes.value).toHaveLength(0);
  expect(view.earned.value).toBeGreaterThan(0);
  expect(view.targetBonus.value).toBe(0);
  expect(view.outcome?.value).toBe('defence');
  for (let i = 0; i < 240; i++) session.presentationDelta(1 / 60, true);
  expect(ui.crashCause.value).toBe('defence');
  ui.restart();
  expect(view.defence?.value).toBe('idle');
  expect(session.run.defence.progress).toBe(0);
  expect(session.run.defence.dodge).toBe(0);
  session.dispose();
});

it('binds practice selection on departure and ignores later marker changes', () => {
  const { ui, session, view, launch } = setup([1, 7, 43]);
  view.setTestUpgrades(true);
  ui.play();
  view.selectTarget(2);
  launch();
  view.selectTarget(0);
  expect(session.run.defence.target?.id).toBe(43);
  expect(view.defence?.value).toBe('scan');
  session.dispose();
});

it.each([7, 44, 43, 1])('binds only qualifying previews for %i', (id) => {
  const { ui, session, view, launch } = setup([7, 44, 43, 1]);
  expect(view.skipTo!(id)).toBe(true);
  ui.play();
  launch();
  expect(view.defence?.value).toBe(id === 1 ? 'idle' : 'scan');
  session.dispose();
});

it('leaves sandbox clear even when defended sites remain', () => {
  const { ui, session, view, launch } = setup([7, 44, 43], [30]);
  expect(view.startSandbox!()).toBe(true);
  ui.play();
  launch();
  expect(view.defence?.value).toBe('idle');
  session.dispose();
});
