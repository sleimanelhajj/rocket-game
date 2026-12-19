// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { DEFAULT_CAREER, VEHICLES } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import {
  parseHeightmapAsset,
  parseTerrainMasks,
  createDistanceWorld,
  createWorldFromHeightmap,
  type HeightmapMeta,
} from '@/sim/world';
import { createArcSession } from './arc-session';
import { STORAGE_KEY, VERSION } from './campaign-save';
import { createUiStateStore } from './stores';

const read = (file: string) => readFileSync('public/assets/terrain/' + file);
const bytes = (file: string) => new Uint8Array(read(file)).buffer;
const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
const grid = parseHeightmapAsset(meta, bytes('island-01.u16'));
if (!meta.masks) throw Error('Island masks missing');
const island = createDistanceWorld(
  createWorldFromHeightmap(
    meta,
    grid,
    parseTerrainMasks(meta.masks, grid.verticesPerSide, bytes(meta.masks.file)),
  ),
);
const day = 86400000;
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const ui = createUiStateStore();
  const session = createArcSession(island, ui);
  ui.openGarage();
  function fly(angle: number) {
    if (ui.screen.value === 'crashed') ui.restart();
    else ui.play();
    session.view.setAngle(angle);
    session.view.launch();
    for (let i = 0; i < 12000; i++) {
      if (session.step(NEUTRAL_CONTROLS, 1 / 60) === 'finished') {
        ui.crash('terrain');
        return;
      }
    }
    throw Error('Flight never finished');
  }
  return { session, ui, view: session.view, fly };
}

it('unlocks only on career victory and keeps sandbox damage through vehicle changes until reset', () => {
  const locked = setup();
  expect(locked.view.startSandbox?.()).toBe(false);
  locked.session.dispose();
  const saved = JSON.stringify({ ...DEFAULT_CAREER, version: VERSION, completedIds: [30] });
  localStorage.setItem(STORAGE_KEY, saved);
  const { session, view, fly, ui } = setup();
  expect(view.startSandbox?.()).toBe(true);
  expect(view.targets).toEqual([]);
  expect(view.setPracticeVehicle(0)).toBe(true);
  expect(view.career.value.levels.fuel).toBe(40);
  fly(5);
  expect(session.treeStrikes.value.length).toBeGreaterThan(0);
  const scars = session.treeStrikes.value;
  expect(view.setPracticeVehicle(2)).toBe(true);
  ui.restart();
  expect(session.treeStrikes.value).toBe(scars);
  expect(view.exitMode?.()).toBe(false);
  ui.crash('terrain');
  expect(view.startSandbox?.()).toBe(true);
  expect(session.treeStrikes.value).toHaveLength(0);
  expect(view.exitMode?.()).toBe(true);
  expect(view.career.value).toEqual(DEFAULT_CAREER);
  expect(view.practice.value).toBe(false);
  expect(session.completedIds.value).toContain(30);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(saved);
  session.dispose();
});

it.each([0, 1, 2, 3, 4])('can complete UTC day %i on the island, saves best independently', (index) => {
  vi.setSystemTime(index * day);
  const { session, view, fly } = setup();
  const before = view.daily.value;
  expect(view.startScenario?.()).toBe(true);
  expect(view.career.value.vehicle).toBe(index);
  expect(view.career.value.levels.fuel).toBe(VEHICLES[index]?.cap);
  expect(view.setPracticeVehicle(3)).toBe(false);
  expect(view.setUnlimitedFuel(true)).toBe(false);
  expect(view.setNuclear?.(true)).toBe(false);
  fly(index < 2 ? 45 : 27);
  expect(view.scenario?.value.complete).toBe(true);
  const result = view.scenario?.value;
  expect(view.earned.value).toBe(0);
  expect(view.daily.value).toEqual(before);
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  session.dispose();
  const reload = setup();
  expect(reload.view.scenario?.value).toEqual(result);
  reload.session.dispose();
});

it('keeps a flight across UTC midnight and refreshes on retry or garage refresh', () => {
  const { session, view, ui } = setup();
  vi.setSystemTime(day - 1);
  view.startScenario?.();
  ui.play();
  vi.setSystemTime(day);
  view.refreshDaily();
  expect(view.scenario?.value.day).toBe(0);
  ui.pause();
  ui.restart();
  expect(view.scenario?.value.day).toBe(1);
  expect(view.career.value.vehicle).toBe(1);
  ui.crash('terrain');
  view.exitMode?.();
  vi.setSystemTime(day * 2);
  view.refreshDaily();
  expect(view.scenario?.value.day).toBe(2);
  session.dispose();
});

it('keeps the best score through a weaker attempt and clears old scenery on retry', () => {
  const { session, ui, view, fly } = setup();
  view.startScenario?.();
  fly(45);
  const best = view.scenario?.value;
  expect(session.treeStrikes.value.length).toBeGreaterThan(0);
  ui.restart();
  expect(session.treeStrikes.value).toHaveLength(0);
  ui.crash('terrain');
  fly(27);
  expect(view.scenario?.value).toEqual(best);
  vi.setSystemTime(day);
  ui.openGarage();
  expect(view.scenario?.value.bestM).toBeNull();
  expect(view.scenarioScoreM?.value).toBe(0);
  expect(view.career.value.vehicle).toBe(1);
  session.dispose();
});
