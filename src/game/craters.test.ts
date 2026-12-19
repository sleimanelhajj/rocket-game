// @vitest-environment jsdom
import { NEUTRAL_CONTROLS } from '@/core';
import { cratersFor } from '@/sim/world/craters';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';

const world = {
  groundHeightAt: () => 20,
  seaLevel: 0,
  halfExtent: 100000,
  launchPad: { x: 0, z: 0, heightM: 20 },
};

it('restores a career crater on reload and undo while isolating practice', () => {
  localStorage.clear();
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  session.view.launch();
  for (let i = 0; i < 1800 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(session.run.terrainContact).toBe(true);
  const saved = cratersFor(world, session.treeStrikes.peek());
  expect(saved).toHaveLength(1);
  session.dispose();
  const nextUi = createUiStateStore();
  const loaded = createArcSession(world, nextUi);
  nextUi.openGarage();
  const terrain = () => cratersFor(world, loaded.treeStrikes.peek());
  expect(terrain()).toEqual(saved);
  loaded.view.setUnlimitedFuel(true);
  expect(terrain()).toEqual([]);
  loaded.view.setUnlimitedFuel(false);
  expect(terrain()).toEqual(saved);
  expect(loaded.view.resetProgress()).toBe(true);
  expect(terrain()).toEqual([]);
  expect(loaded.view.undoReset()).toBe(true);
  expect(terrain()).toEqual(saved);
  loaded.dispose();
});
