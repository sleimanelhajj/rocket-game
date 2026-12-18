// @vitest-environment jsdom
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { TARGETS } from '@/config/target-course';

const base = { ...TARGETS.at(-1)!, x: 0, z: -20000, y: 0, range: 20000 };
function start(level = 40, practice = false) {
  localStorage.clear();
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 4, vehicle: 4, levels: { warhead: level } }),
  );
  const ui = createUiStateStore();
  const s = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 40000,
      launchPad: { x: 0, z: 0, heightM: 0 },
      targets: [base],
    },
    ui,
  );
  ui.openGarage();
  if (practice) s.view.setUnlimitedFuel(true);
  const arm = s.view.setNuclear?.(true);
  function land(z: number) {
    ui.play();
    s.view.launch();
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    s.run.position.set(0, -1, z);
    s.step(NEUTRAL_CONTROLS, 1 / 60);
  }
  return { s, ui, land, arm };
}
it('requires the final upgrade even with Sarmat', () => {
  const { s, arm, land } = start(39);
  expect(arm).toBe(false);
  land(-17000);
  expect(s.view.hit.value).toBeNull();
  s.dispose();
});
it('blocks a direct approach and retains the choice for retries', () => {
  const { s, land, ui } = start();
  land(-20000);
  expect(s.view.intercepted?.value).toBe(true);
  expect(s.run.cause).toBe('shield');
  expect(s.view.hit.value).toBeNull();
  for (let i = 0; i < 160; i++) s.presentationDelta(1 / 30, true);
  ui.restart();
  expect(s.run.finale?.armed).toBe(true);
  s.dispose();
});
it('credits only the marked area and clears the loadout on reset', () => {
  const { s, land, ui, arm } = start();
  expect(arm).toBe(true);
  expect(s.view.targets[0]?.range).toBe(17000);
  land(-17000);
  expect(s.run.wonFinale).toBe(true);
  expect(s.completedIds.value).toContain(30);
  for (let i = 0; i < 38; i++) s.presentationDelta(1 / 30, true);
  expect(ui.screen.value).toBe('crashed');
  expect(s.view.resetProgress()).toBe(true);
  expect(s.view.nuclear?.value).toBe(false);
  s.dispose();
});
it('never grants career victory during rehearsal', () => {
  const { s, land, ui } = start(40, true);
  land(-17000);
  expect(s.view.hit.value?.id).toBe(30);
  expect(s.view.earned.value).toBe(0);
  for (let i = 0; i < 170; i++) s.presentationDelta(1 / 30, true);
  ui.toMenu();
  ui.openGarage();
  expect(s.completedIds.value).toEqual([]);
  expect(s.view.nuclear?.value).toBe(false);
  s.dispose();
});

it('caps the course at 20 km even when flying away from the base', () => {
  const { s, ui } = start();
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(20005, 1200, 0);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.run.cause).toBe('outOfBounds');
  expect(s.view.distance.value).toBe(20000);
  expect(s.view.career.value.best).toBe(20000);
  expect(s.view.hit.value).toBeNull();
  s.dispose();
});
