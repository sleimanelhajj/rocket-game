// @vitest-environment jsdom
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { DEFAULT_CAREER } from '@/config/career';
const world = {
  groundHeightAt: () => 0,
  seaLevel: -1,
  halfExtent: 5000,
  launchPad: { x: 0, z: 0, heightM: 0 },
};
beforeEach(() => localStorage.clear());
it('resets only this garage wallet, restores it across reload and ends undo on Play', () => {
  const ui = createUiStateStore();
  const saved = { cash: 420, best: 203, levels: { ...DEFAULT_CAREER.levels, controls: 3, income: 1 } };
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify(saved));
  localStorage.setItem('unrelated', 'kept');
  const s = createArcSession(world, ui);
  expect(s.view.resetProgress()).toBe(false);
  ui.openGarage();
  expect(s.view.resetProgress()).toBe(true);
  expect(s.view.resetProgress()).toBe(false);
  expect(s.run.levels).toEqual(DEFAULT_CAREER.levels);
  expect(s.view.career.value).toEqual({ ...DEFAULT_CAREER, best: saved.best });
  s.dispose();
  const loaded = createArcSession(world, ui);
  expect(loaded.view.career.value.cash).toBe(0);
  expect(loaded.view.canUndoReset.value).toBe(true);
  expect(loaded.view.undoReset()).toBe(true);
  expect(loaded.view.career.value).toEqual(saved);
  expect(loaded.run.levels.controls).toBe(3);
  expect(loaded.view.undoReset()).toBe(false);
  expect(loaded.view.resetProgress()).toBe(true);
  ui.play();
  expect(loaded.view.canUndoReset.value).toBe(false);
  expect(loaded.view.undoReset()).toBe(false);
  loaded.view.launch();
  for (let i = 0; i < 80; i++) loaded.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(loaded.view.earned.value).toBeGreaterThan(0);
  expect(loaded.view.resetProgress()).toBe(false);
  ui.pause();
  expect(loaded.view.resetProgress()).toBe(false);
  ui.toMenu();
  ui.openGarage();
  expect(loaded.view.resetProgress()).toBe(true);
  expect(loaded.view.distance.value).toBe(0);
  expect(loaded.view.earned.value).toBe(0);
  expect(localStorage.getItem('unrelated')).toBe('kept');
  loaded.dispose();
});

it('credits a run once, closes the wallet during play and restores the improved build on retry', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  s.view.setAngle(45);
  s.view.launch();
  for (let i = 0; i < 330; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const paid = s.view.earned.value;
  expect(paid).toBeGreaterThanOrEqual(100);
  expect(s.view.career.value.cash).toBe(paid);
  ui.crash('terrain');
  expect(s.view.buy('fuel')).toBe(true);
  ui.restart();
  expect(s.view.career.value.cash).toBe(paid - 100);
  expect(s.run.levels.fuel).toBe(1);
  expect(s.run.angle).toBe(45);
  expect(s.view.earned.value).toBe(0);
  expect(s.view.buy('fuel')).toBe(false);
  s.dispose();
});
it('banks partial distance on leaving a paused run without duplicating it', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  s.view.launch();
  for (let i = 0; i < 100; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const paid = s.view.earned.value;
  expect(paid).toBeGreaterThan(0);
  ui.pause();
  ui.toMenu();
  s.dispose();
  const loaded = createArcSession(world, createUiStateStore());
  expect(loaded.view.career.value.cash).toBe(paid);
  loaded.dispose();
});

it('isolates Play from the career and closes a distance run on pagehide', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.play();
  expect(ui.distanceMode.value).toBe(false);
  window.dispatchEvent(new Event('pagehide'));
  expect(ui.screen.value).toBe('flight');
  expect(localStorage.length).toBe(0);
  ui.pause();
  ui.toMenu();
  s.view.openGarage();
  expect(ui.screen.value).toBe('garage');
  ui.play();
  s.view.launch();
  for (let i = 0; i < 70; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const earned = s.view.earned.value;
  expect(earned).toBeGreaterThan(0);
  window.dispatchEvent(new Event('pagehide'));
  expect(ui.screen.value).toBe('menu');
  expect(ui.distanceMode.value).toBe(false);
  s.dispose();
  const saved = createArcSession(world, ui);
  expect(saved.view.career.value.cash).toBe(earned);
  saved.dispose();
});

it('keeps distance rewards after a Structure failure', () => {
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ levels: { propulsion: 3, controls: 3, fuel: 3 } }),
  );
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  s.view.launch();
  for (let i = 0; i < 108; i++) s.step({ ...NEUTRAL_CONTROLS, pitch: -1, yaw: 1 }, 1 / 60);
  expect(s.run.hud().phase).toBe('damaged');
  const atLimit = s.view.distance.value;
  for (let i = 0; i < 1200 && s.run.phase !== 'crashed'; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.run.phase).toBe('crashed');
  expect(s.run.cause).toBe('ground');
  expect(s.view.distance.value).toBeGreaterThan(atLimit);
  const earned = s.view.earned.value;
  expect(earned).toBeGreaterThan(0);
  expect(s.view.career.value.cash).toBe(earned);
  for (let i = 0; i < 60; i++) s.presentationDelta(0.05, true);
  expect(ui.crashCause.value).toBe('structure');
  ui.restart();
  expect(ui.distanceMode.value).toBe(true);
  expect(s.run.damaged).toBe(false);
  expect(s.run.damageAgeS).toBeUndefined();
  expect(s.run.hud()).toMatchObject({ throttle: 1, gLoad: 1 });
  s.dispose();
});

it.each(['ground', 'water'] as const)(
  'plays the %s impact first and holds stats until an explicit retry',
  (surface) => {
    const ui = createUiStateStore();
    const s = createArcSession({ ...world, seaLevel: surface === 'water' ? 0 : -1 }, ui);
    ui.openGarage();
    ui.play();
    s.view.setAngle(45);
    s.view.launch();
    let completed = 0;
    const held = { ...NEUTRAL_CONTROLS, launch: true };
    for (let i = 0; i < 450; i++) if (s.step(held, 1 / 60) === 'finished') completed++;
    expect(completed).toBe(1);
    const finalRun = s.run;
    const paid = s.view.earned.value;
    expect(finalRun.cause).toBe(surface);
    expect(s.presentationDelta(0.25, true)).toBe(0);
    for (let i = 0; i < 20; i++) expect(s.presentationDelta(1, true)).toBeCloseTo(0.0325);
    ui.pause();
    expect(s.presentationDelta(10, true)).toBe(0);
    ui.openSettings();
    for (let i = 0; i < 65; i++) expect(s.presentationDelta(0.05, true)).toBe(0);
    ui.closeSettings();
    ui.resume();
    for (let i = 0; i < 65; i++) expect(s.presentationDelta(0.05, false)).toBe(0);
    for (let i = 0; i < 29; i++) s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('flight');
    expect(s.view.buy('fuel')).toBe(false);
    s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('crashed');
    for (let i = 0; i < 200; i++) {
      expect(s.step(held, 1 / 60)).toBeUndefined();
      expect(s.presentationDelta(0.05, true)).toBe(0);
    }
    expect(s.shopOffset(false)).toBeNull();
    expect(s.view.career.value.cash).toBe(paid);
    expect(s.view.buy('fuel')).toBe(true);
    expect(s.view.earned.value).toBe(paid);
    expect(s.run).toBe(finalRun);
    expect(ui.runId.value).toBe(1);
    ui.restart();
    expect(ui.runId.value).toBe(2);
    expect(s.run.phase).toBe('prelaunch');
    expect(s.view.distance.value).toBe(0);
    s.dispose();
  },
);

it('cancels pending results if the player restarts from pause or leaves Distance Run', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  for (const restart of [true, false]) {
    s.view.launch();
    for (let i = 0; i < 360; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(s.run.phase).toBe('crashed');
    s.presentationDelta(0.05, true);
    ui.pause();
    if (restart) ui.restart();
    else {
      ui.toMenu();
      ui.play();
    }
    for (let i = 0; i < 150; i++) s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('flight');
    expect(ui.distanceMode.value).toBe(restart);
  }
  s.dispose();
});

it('updates the displayed angle only in Distance Run and leaves room for the shop only in the garage', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  expect(s.shopOffset(false)).toBeNull();
  ui.openGarage();
  expect(s.shopOffset(true)).toEqual([0, 0.46]);
  expect(s.shopOffset(false)).toEqual([0.22, 0]);
  const pad = s.run.orientation.clone();
  ui.play();
  expect(s.shopOffset(true)).toBeNull();
  s.view.setAngle(0);
  expect(s.run.orientation.equals(pad)).toBe(false);
  expect(s.view.distance.value).toBe(0);
  expect(s.run.snapshot(0).orientation.equals(s.run.orientation)).toBe(true);
  ui.pause();
  ui.openSettings();
  expect(s.shopOffset(false)).toBeNull();
  s.dispose();
});
