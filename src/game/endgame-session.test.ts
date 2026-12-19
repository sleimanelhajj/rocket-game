// @vitest-environment jsdom
import { NUCLEAR_PRICE, payout, VEHICLES } from '@/config/career';
import { COURSE_PAD_Z, TARGETS } from '@/config/target-course';
import { NEUTRAL_CONTROLS } from '@/core';
import { createArcSession } from './arc-session';
import { MAP_REVISION, STORAGE_KEY, VERSION } from './campaign-save';
import { createUiStateStore } from './stores';

const targets = TARGETS.map((t) => ({
  ...t,
  x: t.east,
  y: 0,
  z: COURSE_PAD_Z - t.north,
  range: Math.hypot(t.east, t.north),
}));
const world = {
  groundHeightAt: () => 0,
  seaLevel: -1,
  halfExtent: 40000,
  launchPad: { x: 0, z: COURSE_PAD_Z, heightM: 0 },
  targets,
};

function seed(cleared: number, vehicle: number, warhead: number, cash: number) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: VERSION,
      mapRevision: MAP_REVISION,
      vehicle,
      cash,
      levels: { fuel: 32, propulsion: 32, controls: 32, structure: 1, income: 32, radius: 32, warhead },
      completedIds: TARGETS.slice(0, cleared).map((t) => t.id),
    }),
  );
}

function open() {
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  const { view } = session;
  ui.openGarage();
  function strike(id: number, clears = true) {
    const before = view.career.value;
    expect(view.targets.map((t) => t.id)).toEqual([id]);
    const target = view.targets[0]!;
    if (ui.screen.value === 'crashed') ui.restart();
    else ui.play();
    view.launch();
    session.step(NEUTRAL_CONTROLS, 1 / 60);
    // Skip travel, leaving collision detection, settlement and persistence to the game.
    // Keep the unarmed attempt's crater off the centre of the final landing zone.
    const offset = id === 30 && !clears ? 250 : 0;
    session.run.position.set(target.x + offset, id === 30 ? -1 : 1, target.z);
    expect(session.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
    expect(view.hit.value?.id ?? null).toBe(clears ? id : null);
    const bonus = clears ? target.reward : 0;
    const expected = payout(view.distance.value, before) + bonus;
    expect(view.targetBonus.value).toBe(bonus);
    expect(view.earned.value).toBe(expected);
    expect(view.career.value.cash).toBe(before.cash + expected);
    for (let i = 0; i < 100; i++) session.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('crashed');
  }
  return { session, view, strike };
}

beforeEach(() => localStorage.clear());

it('keeps each airfield clear and its own payout across reload before Northgate', () => {
  seed(14, 3, 32, 0);
  const first = open();
  first.strike(7);
  expect(first.view.targetBonus.value).toBe(110);
  const afterFirst = first.view.career.value.cash;
  first.session.dispose();

  const second = open();
  expect(second.view.career.value.cash).toBe(afterFirst);
  second.strike(44);
  expect(second.view.targetBonus.value).toBe(112);
  const afterSecond = second.view.career.value.cash;
  second.session.dispose();

  const next = open();
  expect(next.view.career.value.cash).toBe(afterSecond);
  expect(next.view.targets.map((target) => target.id)).toEqual([24]);
  next.session.dispose();
});

it.each([20, 21, 22])('keeps Sejjil out of the next mission after %i saved clears', (cleared) => {
  seed(cleared, 3, 32, VEHICLES[4].price - 1);
  const { session, view } = open();
  expect(view.waitingForSarmat?.value).toBe(true);
  expect(view.targets).toEqual([]);
  expect(view.buyVehicle()).toBe(false);
  expect(view.buyNuclear?.()).toBe(false);
  expect(view.sandboxUnlocked?.value).toBe(false);
  session.dispose();
});

it('gates the column after Stonecross and keeps the first army base hit across reload', () => {
  seed(19, 3, 31, 20000);
  const first = open();
  first.strike(28);
  expect(first.view.waitingForSarmat?.value).toBe(true);
  expect(first.view.targets).toEqual([]);
  expect(first.view.buyVehicle()).toBe(false);
  expect(first.view.buy('warhead')).toBe(true);
  const cash = first.view.career.value.cash;
  expect(first.view.buyVehicle()).toBe(true);
  expect(first.view.career.value.cash).toBe(cash - VEHICLES[4].price);
  expect(first.view.waitingForSarmat?.value).toBe(false);
  first.strike(42);
  expect(first.session.completedIds.value).toHaveLength(21);
  expect(first.view.baseIntegrity?.value).toBe(100);
  first.strike(43, false);
  expect(first.view.baseIntegrity?.value).toBe(50);
  expect(first.session.completedIds.value).not.toContain(43);
  first.session.dispose();

  const second = open();
  expect(second.view.baseIntegrity?.value).toBe(50);
  second.strike(43);
  expect(second.view.baseIntegrity?.value).toBe(0);
  expect(second.view.sandboxUnlocked?.value).toBe(false);
  second.strike(30, false);
  expect(second.view.buyNuclear?.()).toBe(false);
  second.session.dispose();
});

it('clears the compound with Warhead 40 but requires a paid nuclear strike to win', () => {
  seed(21, 4, 40, NUCLEAR_PRICE - 1);
  const first = open();
  expect(first.view.buyNuclear?.()).toBe(false);
  first.strike(43);
  expect(first.view.baseIntegrity?.value).toBe(0);
  expect(first.view.setNuclear?.(true)).toBe(false);
  first.strike(30, false);
  const balance = first.view.career.value.cash;
  expect(first.view.buyNuclear?.()).toBe(true);
  expect(first.view.buyNuclear?.()).toBe(false);
  expect(first.view.career.value.cash).toBe(balance - NUCLEAR_PRICE);
  first.session.dispose();

  const second = open();
  expect(second.view.nuclear?.value).toBe(true);
  expect(second.view.career.value.levels).toMatchObject({ fuel: 32, propulsion: 32 });
  second.strike(30);
  expect(second.session.showEnding).toBe(true);
  expect(second.session.completedIds.value).toEqual(TARGETS.map((t) => t.id));
  expect(second.view.sandboxUnlocked?.value).toBe(true);
  second.session.dispose();
});
