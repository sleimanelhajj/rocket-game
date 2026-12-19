// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { DEFAULT_CAREER } from '@/config/career';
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
  expect(locked.view.setLayout?.([])).toBe(false);
  expect(locked.view.startSandbox?.()).toBe(false);
  locked.session.dispose();
  const saved = JSON.stringify({ ...DEFAULT_CAREER, version: VERSION, completedIds: [30] });
  localStorage.setItem(STORAGE_KEY, saved);
  const { session, view, fly, ui } = setup();
  expect(view.startSandbox?.()).toBe(true);
  expect(view.targets).toEqual([]);
  const lots = [{ id: 1000, model: 'Tank', x: -176, z: 9456 }];
  expect(view.setLayout?.(lots)).toBe(true);
  expect(view.layout?.value).toEqual(lots);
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
