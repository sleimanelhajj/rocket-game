// @vitest-environment jsdom
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { ARC } from '@/config/arc-run';
import { droneAirframe } from '@/config/drone-airframes';
import { TARGETS } from '@/config/target-course';
import { createSkyRoute } from '@/sim/sky-rings';
import { DEFAULT_CAREER, PRICES, TRACKS, type Track } from '@/config/career';
const world = {
  groundHeightAt: () => 0,
  seaLevel: -1,
  halfExtent: 100000,
  launchPad: { x: 0, z: 0, heightM: 0 },
};
beforeEach(() => localStorage.clear());
function unlockedSession(course: Parameters<typeof createArcSession>[0] = world) {
  const ui = createUiStateStore();
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ version: 4, completedIds: [30] }));
  const session = createArcSession(course, ui);
  expect(session.enterDrones()).toBe(true);
  expect(ui.screen.value).toBe('flight');
  expect(ui.runId.value).toBe(1);
  expect(session.run.phase).toBe('prelaunch');
  expect(session.run.angle).toBe(ARC.startAngle);
  expect(session.run.drone).toBe(true);
  expect(session.view.career.value.drone).toBe(true);
  return { session, ui };
}

it('opens drones on a fresh standalone visit without granting Sandbox or changing rockets', () => {
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  expect(session.view.droneUnlocked?.value).toBe(true);
  expect(session.enterDrones()).toBe(true);
  expect(session.run.drone).toBe(true);
  expect(session.view.sandboxUnlocked?.value).toBe(false);
  ui.pause();
  ui.toMenu();
  expect(session.view.drone?.value).toBe(false);
  expect(session.enterDrones()).toBe(true);
  session.dispose();
});

it.each(['basic', 'full'])('requires Voss on the %s portal even with standalone review data', (mode) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  localStorage.setItem('missile-launcher:drone-preview', '1');
  const ui = createUiStateStore();
  const locked = createArcSession(world, ui);
  expect(locked.view.droneUnlocked?.value).toBe(false);
  expect(locked.enterDrones()).toBe(false);
  expect(ui.screen.value).toBe('menu');
  locked.dispose();
});

it('requires the menu to enter the second campaign', () => {
  const { session } = unlockedSession();
  const run = session.run;
  expect(session.enterDrones()).toBe(false);
  expect(session.run).toBe(run);
  session.dispose();
});

it('keeps the selected climb angle and upgrades while isolating drone earnings through reset and undo', () => {
  const { session, ui } = unlockedSession();
  session.view.setAngle(45);
  session.view.launch();
  for (let i = 0; i < 3600 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(session.run.phase).toBe('crashed');
  ui.crash('terrain');
  expect(session.view.buy('fuel')).toBe(true);
  const chapter = session.view.career.value;
  ui.restart();
  expect(session.run.levels.fuel).toBe(1);
  expect(session.run.angle).toBe(45);
  ui.pause();
  ui.openSettings();
  expect(session.view.career.value).toEqual(chapter);
  ui.toMenu();
  expect(session.view.career.value).toEqual(DEFAULT_CAREER);
  expect(session.run.drone).toBe(false);
  expect(session.run.angle).toBe(ARC.startAngle);
  expect(session.enterDrones()).toBe(true);
  expect(session.run.angle).toBe(45);
  expect(session.view.career.value).toEqual(chapter);
  ui.pause();
  ui.restart();
  session.view.launch();
  for (let i = 0; i < 3600 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  ui.crash('terrain');
  const beforeReset = session.view.career.value;
  expect(session.view.resetProgress()).toBe(true);
  expect(ui.screen.value).toBe('garage');
  expect(session.view.career.value.drone).toBeFalsy();
  session.dispose();
  const loaded = createArcSession(world, ui);
  expect(loaded.view.undoReset()).toBe(true);
  expect(loaded.view.sandboxUnlocked!.value).toBe(true);
  expect(loaded.view.career.value).toEqual(DEFAULT_CAREER);
  ui.toMenu();
  expect(loaded.enterDrones()).toBe(true);
  expect(loaded.view.career.value).toEqual(beforeReset);
  loaded.dispose();
});

it('starts drone ring routes at the actual aircraft position on the pad and runway', () => {
  const first = TARGETS[0]!;
  const target = {
    ...first,
    x: first.east,
    y: 0,
    z: -first.north,
    range: Math.hypot(first.east, first.north),
  };
  const { session, ui } = unlockedSession({ ...world, targets: [target] });
  expect(session.rings).toEqual(createSkyRoute(session.run.position, target, world));
  ui.crash('terrain');
  ui.openGarage();
  expect(session.view.setTestUpgrades(true)).toBe(true);
  expect(session.view.setPracticeVehicle(2)).toBe(true);
  ui.play();
  expect(session.rings).toEqual(createSkyRoute(session.run.position, target, world, 2));
  session.dispose();
});

it('loans all six drones and allows one MQ-9 release after liftoff', () => {
  const { session, ui } = unlockedSession();
  const { view } = session;
  ui.crash('terrain');
  ui.openGarage();
  expect(view.startSandbox!()).toBe(true);
  expect(view.career.value.vehicle).toBe(5);
  expect(view.setPracticeVehicle(6)).toBe(false);
  expect(view.setPracticeVehicle(2)).toBe(true);
  expect(view.setPracticeVehicle(5)).toBe(true);
  expect(view.setPracticeVehicle(2)).toBe(true);
  ui.play();
  expect(view.canReleasePayload!.value).toBe(false);
  expect(view.releasePayload!()).toBe(false);
  const runwayY = session.run.position.y;
  view.launch();
  const taxiFrames = Math.floor(droneAirframe(2).rollSeconds * 60) - 1;
  for (let i = 0; i < taxiFrames; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(session.run.position.y).toBeCloseTo(runwayY);
  expect(view.canReleasePayload!.value).toBe(false);
  expect(view.releasePayload!()).toBe(false);
  for (let i = 0; i < 240 && !session.run.canReleasePayload; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(session.run.position.y).toBeGreaterThan(runwayY);
  expect(view.canReleasePayload!.value).toBe(true);
  ui.pause();
  expect(view.canReleasePayload!.value).toBe(false);
  expect(view.releasePayload!()).toBe(false);
  ui.resume();
  expect(view.canReleasePayload!.value).toBe(true);
  expect(view.releasePayload!()).toBe(true);
  expect(view.canReleasePayload!.value).toBe(false);
  expect(view.payloadReleased!.value).toBe(true);
  expect(view.releasePayload!()).toBe(false);
  ui.pause();
  ui.restart();
  expect(view.canReleasePayload!.value).toBe(false);
  expect(view.payloadReleased!.value).toBe(false);
  session.dispose();
});
it('resets only this garage wallet, restores it across reload and ends undo on Play', () => {
  const ui = createUiStateStore();
  const saved = {
    vehicle: 0,
    cash: 420,
    best: 203,
    levels: { ...DEFAULT_CAREER.levels, controls: 3, income: 1 },
  };
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ ...saved, version: 2 }));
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
  for (let i = 0; i < 720; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const paid = s.view.earned.value;
  expect(paid).toBeGreaterThanOrEqual(10);
  expect(s.view.career.value.cash).toBe(paid);
  ui.crash('terrain');
  expect(s.view.buy('fuel')).toBe(true);
  ui.restart();
  expect(s.view.career.value.cash).toBe(paid - 10);
  expect(s.run.levels.fuel).toBe(1);
  expect(s.run.angle).toBe(45);
  expect(s.view.earned.value).toBe(0);
  expect(s.view.buy('fuel')).toBe(false);
  s.dispose();
});

describe('temporary practice options', () => {
  const key = 'missile-launcher:career:v1';
  const profile = { vehicle: 0, cash: 137, best: 23, levels: { ...DEFAULT_CAREER.levels, controls: 1 } };
  const saved = JSON.stringify({ version: 2, ...profile });
  const custom = { warhead: 3, radius: 4, fuel: 13, propulsion: 9, controls: 0, income: 40, structure: 2 };

  it.each([0, 1, 2, 3, 4])('previews and launches rocket %i without ownership changes', (index) => {
    localStorage.setItem(key, saved);
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    const { view } = s;
    ui.openGarage();
    expect(view.setPracticeVehicle(index)).toBe(false);
    view.setTestUpgrades(true);
    view.setPracticeLevel('controls', 40);
    expect(view.setPracticeVehicle(index)).toBe(true);
    const preview = s.run;
    for (const bad of [-1, 5, 1.5, NaN, Infinity]) expect(view.setPracticeVehicle(bad)).toBe(false);
    expect(s.run).toBe(preview);
    expect(preview.vehicle).toBe(index);
    ui.play();
    expect(view.setPracticeVehicle(1)).toBe(false);
    view.launch();
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(s.run.vehicle).toBe(index);
    expect(s.run.levels.controls).toBe(40);
    ui.pause();
    ui.toMenu();
    expect(view.career.value).toEqual(profile);
    expect(localStorage.getItem(key)).toBe(saved);
    s.dispose();
  });

  it('restores purchased levels when editing ends and keeps unlimited fuel independent', () => {
    localStorage.setItem(key, saved);
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    const { view } = s;
    ui.openGarage();
    expect(view.setPracticeLevel('controls', 0)).toBe(false);
    view.setUnlimitedFuel(true);
    expect(view.setPracticeLevel('controls', 0)).toBe(false);
    view.setTestUpgrades(true);
    expect(view.testUpgrades.value).toBe(true);
    expect(view.career.value).toEqual(profile);
    const purchased = s.run.levels;
    for (const track of TRACKS) {
      const cap = PRICES[track].length;
      const before = view.career.value.levels;
      expect(view.setPracticeLevel(track, cap)).toBe(true);
      expect(s.run.levels).toEqual({ ...before, [track]: cap });
      expect(view.setPracticeLevel(track, 0)).toBe(true);
      expect(s.run.levels).toEqual({ ...before, [track]: 0 });
    }
    expect(purchased).toEqual(profile.levels);
    expect(view.setTestUpgrades(true)).toBe(true);
    expect(view.career.value.levels.controls).toBe(0);
    view.setTestUpgrades(false);
    expect(view.testUpgrades.value).toBe(false);
    expect(view.career.value).toEqual(profile);
    expect(s.run.levels).toEqual(profile.levels);
    expect(s.run.unlimitedFuel).toBe(true);
    expect(view.practice.value).toBe(true);
    view.setUnlimitedFuel(false);
    expect(view.practice.value).toBe(false);
    expect(view.buy('fuel')).toBe(true);
    view.setTestUpgrades(true);
    expect(view.career.value.levels).toEqual({ ...profile.levels, fuel: 1 });
    s.dispose();
  });

  it('rejects unknown tracks, out-of-bounds values and edits during a flight', () => {
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    const { view } = s;
    ui.openGarage();
    view.setTestUpgrades(true);
    expect(view.practice.value).toBe(true);
    const preview = s.run;
    for (const track of TRACKS) {
      for (const value of [-1, 1.1, Infinity, NaN, PRICES[track].length + 1]) {
        expect(view.setPracticeLevel(track, value)).toBe(false);
      }
    }
    expect(view.setPracticeLevel('constructor' as Track, 1)).toBe(false);
    expect(s.run).toBe(preview);
    ui.play();
    expect(view.setPracticeLevel('income', 30)).toBe(false);
    ui.pause();
    expect(view.setPracticeLevel('fuel', 7)).toBe(false);
    expect(view.career.value).toEqual(DEFAULT_CAREER);
    s.dispose();
  });

  it('edits the next practice attempt without rewriting the completed flight', () => {
    localStorage.setItem(key, saved);
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    const { view } = s;
    ui.openGarage();
    view.setTestUpgrades(true);
    view.setPracticeLevel('controls', 2);
    ui.play();
    view.launch();
    for (let i = 0; i < 900 && s.run.phase !== 'crashed'; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
    for (let i = 0; i < 70; i++) s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('crashed');
    const previous = s.run;
    const distance = view.distance.value;
    expect(view.setPracticeLevel('controls', 26)).toBe(true);
    expect(view.setPracticeVehicle(4)).toBe(true);
    expect(previous.vehicle).toBe(0);
    expect(view.career.value.levels.controls).toBe(26);
    expect(s.run).toBe(previous);
    expect(previous.levels.controls).toBe(2);
    expect(view.distance.value).toBe(distance);
    ui.restart();
    expect(s.run.levels.controls).toBe(26);
    expect(s.run.vehicle).toBe(4);
    expect(view.runPractice.value).toBe(true);
    expect(localStorage.getItem(key)).toBe(saved);
    s.dispose();
  });

  it.each([
    [true, false],
    [false, true],
    [true, true],
  ])('isolates an attempt, pause, retry and exit for custom=%s and unlimited=%s', (upgrades, fuel) => {
    localStorage.setItem(key, saved);
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    const { view } = s;
    expect(view.setTestUpgrades(true)).toBe(false);
    ui.openGarage();
    expect(view.practice.value).toBe(false);
    if (upgrades) {
      expect(view.setTestUpgrades(true)).toBe(true);
      for (const track of TRACKS) expect(view.setPracticeLevel(track, custom[track])).toBe(true);
    }
    if (fuel) expect(view.setUnlimitedFuel(true)).toBe(true);
    const levels = upgrades ? custom : profile.levels;
    expect(view.career.value).toEqual({ ...profile, levels });
    expect(s.run.levels).toEqual(levels);
    expect(s.run.unlimitedFuel).toBe(fuel);
    expect(view.buy('fuel')).toBe(false);
    expect(view.resetProgress()).toBe(false);
    ui.play();
    expect(view.setUnlimitedFuel(!fuel)).toBe(false);
    view.launch();
    for (let i = 0; i < 130; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(view.distance.value).toBeGreaterThan(profile.best);
    expect(view.earned.value).toBe(0);
    expect(view.career.value.cash).toBe(profile.cash);
    expect(view.career.value.best).toBe(profile.best);
    expect(s.run.fuelFraction === 1).toBe(fuel);
    ui.pause();
    expect(view.setTestUpgrades(!upgrades)).toBe(false);
    ui.openSettings();
    expect(view.setUnlimitedFuel(!fuel)).toBe(false);
    ui.closeSettings();
    ui.restart();
    expect(view.runPractice.value).toBe(true);
    expect(view.distance.value).toBe(0);
    expect(s.run.unlimitedFuel).toBe(fuel);
    expect(s.run.levels).toEqual(levels);
    window.dispatchEvent(new Event('pagehide'));
    expect(view.practice.value).toBe(false);
    ui.openGarage();
    expect(view.career.value).toEqual(profile);
    expect(s.run.levels).toEqual(profile.levels);
    expect(s.run.unlimitedFuel).toBe(false);
    s.dispose();
    expect(localStorage.getItem(key)).toBe(saved);
  });

  it('leaves the reset backup intact through practice, including reload', () => {
    localStorage.setItem(key, saved);
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    ui.openGarage();
    expect(s.view.resetProgress()).toBe(true);
    const afterReset = localStorage.getItem(key);
    s.view.setTestUpgrades(true);
    s.view.setPracticeLevel('fuel', 10);
    expect(s.view.undoReset()).toBe(false);
    ui.play();
    s.view.launch();
    for (let i = 0; i < 120; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
    ui.pause();
    ui.toMenu();
    s.dispose();
    expect(localStorage.getItem(key)).toBe(afterReset);
    const restored = createArcSession(world, ui);
    ui.openGarage();
    expect(restored.view.practice.value).toBe(false);
    expect(restored.view.undoReset()).toBe(true);
    expect(restored.view.career.value).toEqual(profile);
    restored.dispose();
  });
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

it('ignores play from the menu and closes a distance run on pagehide', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.play();
  expect(ui.inSession.value).toBe(false);
  window.dispatchEvent(new Event('pagehide'));
  expect(ui.screen.value).toBe('menu');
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
  expect(ui.inSession.value).toBe(false);
  s.dispose();
  const saved = createArcSession(world, ui);
  expect(saved.view.career.value.cash).toBe(earned);
  saved.dispose();
});

it('keeps distance rewards after a Structure failure', () => {
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 2, levels: { propulsion: 40, controls: 40, fuel: 40, structure: 1 } }),
  );
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  // Leave room to turn, then dive before reaching the island limit.
  s.view.setAngle(8);
  s.view.launch();
  for (let i = 0; i < 265; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  for (let i = 0; i < 155 && !s.run.damaged; i++) s.step({ ...NEUTRAL_CONTROLS, yaw: 1 }, 1 / 60);
  expect(s.run.hud().phase).toBe('damaged');
  const atLimit = s.view.distance.value;
  for (let i = 0; i < 30000 && s.run.phase !== 'crashed'; i++)
    s.step({ ...NEUTRAL_CONTROLS, pitch: s.run.velocity.y > -200 ? -1 : 0 }, 1 / 60);
  expect(s.run.phase).toBe('crashed');
  expect(s.run.cause).toBe('ground');
  expect(s.view.distance.value).toBeGreaterThan(atLimit);
  const earned = s.view.earned.value;
  expect(earned).toBeGreaterThan(0);
  expect(s.view.career.value.cash).toBe(earned);
  for (let i = 0; i < 70; i++) s.presentationDelta(0.05, true);
  expect(ui.crashCause.value).toBe('structure');
  ui.restart();
  expect(ui.inSession.value).toBe(true);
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
    for (let i = 0; i < 750; i++) if (s.step(held, 1 / 60) === 'finished') completed++;
    expect(completed).toBe(1);
    const finalRun = s.run;
    const paid = s.view.earned.value;
    expect(finalRun.cause).toBe(surface);
    expect(s.presentationDelta(0.25, true)).toBe(0);
    for (let i = 0; i < 20; i++) expect(s.presentationDelta(1, true)).toBeCloseTo(0.045);
    ui.pause();
    expect(s.presentationDelta(10, true)).toBe(0);
    ui.openSettings();
    for (let i = 0; i < 65; i++) expect(s.presentationDelta(0.05, true)).toBe(0);
    ui.closeSettings();
    ui.resume();
    for (let i = 0; i < 65; i++) expect(s.presentationDelta(0.05, false)).toBe(0);
    for (let i = 0; i < 47; i++) s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('flight');
    expect(s.view.buy('fuel')).toBe(false);
    s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('crashed');
    for (let i = 0; i < 200; i++) {
      expect(s.step(held, 1 / 60)).toBeUndefined();
      expect(s.presentationDelta(0.05, true)).toBe(0.05);
    }
    expect(s.shopOffset(false)).toEqual([0.22, 0]);
    expect(s.shopOffset(true)).toEqual([0, 0.3]);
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
    for (let i = 0; i < 750; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(s.run.phase).toBe('crashed');
    s.presentationDelta(0.05, true);
    ui.pause();
    if (restart) ui.restart();
    else ui.toMenu();
    for (let i = 0; i < 150; i++) s.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe(restart ? 'flight' : 'menu');
    expect(ui.inSession.value).toBe(restart);
  }
  s.dispose();
});

it('updates the displayed angle only in Distance Run and leaves room for the shop before takeoff', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  expect(s.shopOffset(false)).toBeNull();
  ui.openGarage();
  expect(s.shopOffset(true)).toEqual([0, 0.3]);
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

it('settles unshielded Mach loss exactly once and allows a protected retry', () => {
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 3, vehicle: 4, cash: 600, levels: { propulsion: 40, controls: 40, fuel: 40 } }),
  );
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  const fly = () => {
    s.view.launch();
    for (let i = 0; i < 200; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  };
  fly();
  const earned = s.view.earned.peek();
  expect(s.run.cause).toBe('shockwave');
  expect(earned).toBeGreaterThan(0);
  expect(ui.screen.peek()).toBe('flight');
  for (let i = 0; i < 70; i++) s.presentationDelta(0.05, true);
  expect(ui.crashCause.peek()).toBe('shockwave');
  expect(s.view.buy('structure')).toBe(true);
  expect(s.view.career.peek().cash).toBe(earned);
  ui.restart();
  expect(s.run.crossedMach).toBe(false);
  fly();
  expect(s.run.crossedMach).toBe(true);
  expect(s.run.phase).toBe('cruise');
  s.dispose();
});

it('credits only a completed reward from the same results screen and blocks repeated requests', async ({
  onTestFinished,
}) => {
  const ui = createUiStateStore();
  let complete!: (ok: boolean) => void;
  const ad = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        complete = resolve;
      }),
  );
  const session = createArcSession(world, ui, undefined, undefined, ad);
  onTestFinished(session.dispose);
  const request = session.view.requestReward!;
  const finish = () => {
    session.view.launch();
    for (let i = 0; i < 900 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
    for (let i = 0; i < 70; i++) session.presentationDelta(0.05, true);
    expect(ui.screen.value).toBe('crashed');
  };
  ui.openGarage();
  ui.play();
  expect(await request('upgrade', 'radius')).toBe(false);
  expect(ad).not.toHaveBeenCalled();
  finish();
  const prior = session.view.career.value;
  const late = request('upgrade', 'radius');
  expect(await request('distance')).toBe(false);
  expect(ad).toHaveBeenCalledTimes(1);
  ui.restart();
  complete(true);
  expect(await late).toBe(false);
  expect(session.view.career.value).toEqual(prior);
  finish();
  const balance = session.view.career.value.cash;
  const distancePay = session.view.earned.value - session.view.targetBonus.value;
  const denied = request('upgrade', 'radius');
  complete(false);
  expect(await denied).toBe(false);
  expect(session.view.career.value.levels.radius).toBe(0);
  const awarded = request('upgrade', 'radius');
  complete(true);
  expect(await awarded).toBe(true);
  expect(await request('distance')).toBe(false);
  expect(ad).toHaveBeenCalledTimes(3);
  expect(session.view.career.value.cash).toBe(balance + distancePay);
  expect(session.view.rewardBonus?.value).toBe(distancePay);
  ui.restart();
  expect(session.run.levels.propulsion).toBe(1);
  expect(session.run.levels.radius).toBe(1);
});

it('flies at automatic full power regardless of legacy throttle inputs and keeps ground damage through results and restart', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  s.view.launch();
  const controls = { ...NEUTRAL_CONTROLS, throttle: 0 };
  s.step(controls, 1 / 60);
  expect(s.run.phase).not.toBe('prelaunch');
  expect(s.run.throttle).toBe(1);
  for (let i = 0; i < 1800 && s.run.phase !== 'crashed'; i++) s.step(controls, 1 / 60);
  expect(s.run.cause).toBe('ground');
  const strikes = s.treeStrikes.peek();
  expect(strikes.length).toBeGreaterThan(0);
  for (let i = 0; i < 100; i++) s.presentationDelta(0.05, true);
  expect(s.treeStrikes.peek()).toEqual(strikes);
  ui.restart();
  expect(s.treeStrikes.peek()).toEqual(strikes);
  s.dispose();
});
