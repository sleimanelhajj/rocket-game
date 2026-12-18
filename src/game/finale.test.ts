// @vitest-environment jsdom
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { TARGETS } from '@/config/target-course';

const base = { ...TARGETS.at(-1)!, x: 0, z: -12000, y: 0, range: 12000 };
function start(level = 40, practice = false) {
  localStorage.clear();
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({
      version: 4,
      vehicle: 4,
      nuclearOwned: level === 40,
      levels: { warhead: level, fuel: 40, propulsion: 40 },
    }),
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
  land(-10500);
  expect(s.view.hit.value).toBeNull();
  s.dispose();
});
it('blocks a direct approach and retains the choice for retries', () => {
  const { s, ui } = start();
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, 300, -11120);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.run.phase).toBe('cruise');
  expect(s.run.interceptProgress).toBeGreaterThan(0);
  for (let i = 0; i < 75; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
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
  expect(s.view.targets[0]?.range).toBe(10500);
  land(-10500);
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
  land(-10500);
  expect(s.view.hit.value?.id).toBe(30);
  expect(s.view.earned.value).toBe(0);
  for (let i = 0; i < 170; i++) s.presentationDelta(1 / 30, true);
  ui.toMenu();
  ui.openGarage();
  expect(s.completedIds.value).toEqual([]);
  expect(s.view.nuclear?.value).toBe(true);
  s.dispose();
});

it('caps the course at 12 km even when flying away from the base', () => {
  const { s, ui } = start();
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(12005, 1200, 0);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.run.cause).toBe('outOfBounds');
  expect(s.view.distance.value).toBe(12000);
  expect(s.view.career.value.best).toBe(12000);
  expect(s.view.hit.value).toBeNull();
  s.dispose();
});

it('sells the permanent option once, keeps it across reload and respects reset undo', async () => {
  const { createCareerStore } = await import('./career');
  const { NUCLEAR_PRICE } = await import('@/config/career');
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 4, cash: NUCLEAR_PRICE, vehicle: 4, levels: { warhead: 40 } }),
  );
  const w = createCareerStore();
  expect(w.buyNuclear()).toBe(true);
  expect(w.buyNuclear()).toBe(false);
  expect(w.career.value.cash).toBe(0);
  const saved = createCareerStore();
  expect(saved.career.value.nuclearOwned).toBe(true);
  saved.resetProgress();
  expect(saved.career.value.nuclearOwned).toBeFalsy();
  const reset = createCareerStore();
  expect(reset.undoReset()).toBe(true);
  expect(reset.career.value.nuclearOwned).toBe(true);
});
it('jumps to the last mission without granting a career clear or keeping the loaner', () => {
  localStorage.clear();
  const ui = createUiStateStore();
  const s = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 40000,
      launchPad: { x: 0, z: 0, heightM: 0 },
      targets: [{ ...TARGETS[0]!, x: 0, y: 0, z: -120, range: 120 }, base],
    },
    ui,
  );
  ui.openGarage();
  expect(s.view.skipTo?.(base.id)).toBe(true);
  expect(s.view.targets[0]?.id).toBe(30);
  expect(s.view.nuclear?.value).toBe(true);
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, -1, -10500);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.showEnding).toBe(true);
  expect(s.run.wonFinale).toBe(true);
  for (let i = 0; i < 45; i++) s.presentationDelta(1 / 30, true);
  expect(s.view.exitPreview?.()).toBe(true);
  expect(s.view.targets[0]?.id).toBe(41);
  expect(s.view.career.value.vehicle).toBe(0);
  expect(s.view.earned.value).toBe(0);
  s.dispose();
});

it('shows conservation advice once every five launches and only at full throttle on a plateau', async () => {
  const { createFuelCoach } = await import('./fuel-coach');
  const coach = createFuelCoach();
  for (let i = 0; i < 7; i++) {
    coach.launch();
    expect(coach.update(0.2, 1, 38, 42)).toBe(false);
    expect(coach.update(0.4, 1, 42, 42)).toBe(false);
    expect(coach.update(0.4, 1, 42, 42)).toBe(i % 5 === 0);
    expect(coach.update(0.1, 0.5, 42, 42)).toBe(false);
  }
});
