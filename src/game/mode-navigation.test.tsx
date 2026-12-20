// @vitest-environment jsdom
/** Exercise the actual UI state machine and career lifecycle together. See screens.md §10. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { GAME_CONFIG } from '@/config/game';
import { NEUTRAL_CONTROLS } from '@/core';
import { AppShell } from '@/ui/app-shell';
import { createArcSession } from './arc-session';
import { createPlayerInput } from './player-input';
import { createHudStore, createUiStateStore } from './stores';

const world = {
  groundHeightAt: () => 0,
  seaLevel: -1,
  halfExtent: 5000,
  launchPad: { x: 0, z: 0, heightM: 0 },
};

function setup() {
  const ui = createUiStateStore();
  const hud = createHudStore();
  const session = createArcSession(world, ui);
  const pointerDown = vi.fn();
  render(
    <div onPointerDown={pointerDown}>
      <AppShell
        ui={ui}
        actions={ui}
        hud={hud}
        career={session.view}
        settings={{ settings: signal(DEFAULT_SETTINGS), update: vi.fn(), reset: vi.fn() }}
      />
    </div>,
  );
  return { ui, hud, session, pointerDown };
}

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('sets the launch angle, launches, steers, keeps full power and restarts by mouse', ({
  onTestFinished,
}) => {
  const { session, ui, hud } = setup();
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 960, 540);
  const input = createPlayerInput(
    canvas,
    canvas,
    ui,
    signal(DEFAULT_SETTINGS),
    () => session.run.phase === 'prelaunch',
  );
  onTestFinished(input.dispose);
  onTestFinished(session.dispose);
  const tick = () =>
    act(() => {
      session.step(input.sample(1 / 60)!, 1 / 60);
      hud.publish(session.run.hud());
    });
  click('Distance Run');
  click('Play');
  tick();
  fireEvent.input(screen.getByRole('slider', { name: /launch angle/i }), { target: { value: '42' } });
  expect(session.run.angle).toBe(42);
  click('Launch');
  tick();
  fireEvent.pointerMove(canvas, { clientX: 720, clientY: 270, pointerType: 'mouse' });
  fireEvent.pointerDown(canvas, { button: 2, pointerType: 'mouse' });
  fireEvent.pointerUp(canvas, { button: 2, pointerType: 'mouse' });
  tick();
  expect(session.run.steering.yaw).toBeGreaterThan(0);
  expect(session.run.throttle).toBe(1);
  click('Pause');
  click('Resume');
  tick();
  expect(session.run.throttle).toBe(1);
  click('Pause');
  click('Restart');
  expect(session.run.phase).toBe('prelaunch');
});

it('keeps a held S from ending Controls 1 in midair or retrying after impact playback', ({
  onTestFinished,
}) => {
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ levels: { controls: 1 } }));
  const { ui, hud, session } = setup();
  const canvas = document.createElement('canvas');
  const input = createPlayerInput(
    canvas,
    canvas,
    ui,
    signal(DEFAULT_SETTINGS),
    () => session.run.phase === 'prelaunch',
  );
  onTestFinished(input.dispose);
  onTestFinished(session.dispose);
  const dt = 1 / 60;
  const tick = () => {
    const controls = input.sample(dt);
    if (!controls) throw Error('Expected live flight controls');
    return session.step(controls, dt);
  };
  click('Distance Run');
  click('Play');
  const run = session.run;
  const id = ui.runId.value;
  expect(run.levels).toEqual({
    warhead: 0,
    radius: 0,
    controls: 1,
    fuel: 0,
    propulsion: 0,
    structure: 0,
    income: 0,
  });
  fireEvent.keyDown(window, { code: 'Space' });
  expect(tick()).toBeUndefined();
  act(() => hud.publish(run.hud()));
  click('Launch');
  expect(tick()).toBe('launched');
  fireEvent.keyUp(window, { code: 'Space' });
  fireEvent.keyDown(window, { code: 'KeyS' });
  act(() => {
    expect(tick()).toBeUndefined();
    expect(run.steering.pitch).toBe(0);
    for (let i = 0; i < 600; i++) {
      if (tick() === 'finished') break;
      expect(ui.screen.value).toBe('flight');
    }
    hud.publish(run.hud());
  });
  expect(run.phase).toBe('crashed');
  expect(run.position.y).toBeCloseTo(world.groundHeightAt());
  expect(run.cause).toBe('ground');
  const earned = session.view.earned.value;
  expect(earned).toBeGreaterThan(0);
  act(() => {
    session.presentationDelta(dt, true);
    for (let i = 0; i < Math.floor(GAME_CONFIG.distanceImpact.durationS / dt) - 1; i++) {
      expect(tick()).toBeUndefined();
      session.presentationDelta(dt, true);
    }
  });
  expect(ui.screen.value).toBe('flight');
  act(() => {
    for (let i = 0; i < 3; i++) session.presentationDelta(dt, true);
  });
  fireEvent.keyDown(window, { code: 'KeyS', repeat: true });
  fireEvent.keyUp(window, { code: 'KeyS' });
  expect(ui.screen.value).toBe('crashed');
  expect(ui.runId.value).toBe(id);
  expect(session.run).toBe(run);
  expect(session.view.earned.value).toBe(earned);
  expect(input.sample(dt)).toBeNull();
  click('Retry');
  expect(ui.runId.value).toBe(id + 1);
  expect(session.run.phase).toBe('prelaunch');
});

it('offers the workshop, locked chapter, locked sandbox and settings from the main menu', ({ onTestFinished }) => {
  const { ui, session, pointerDown } = setup();
  onTestFinished(session.dispose);
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    '01Distance Run',
    '02Drone CampaignDefeat Voss',
    'SandboxWin career to unlock',
    'Settings',
  ]);
  click('Distance Run');
  expect(ui.screen.value).toBe('garage');
  click('Play');
  fireEvent.pointerDown(button('Main menu'));
  expect(pointerDown).not.toHaveBeenCalled();
  click('Main menu');
  expect(ui.screen.value).toBe('menu');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('banks a partial run just once on returning to the menu', ({ onTestFinished }) => {
  const { ui, hud, session } = setup();
  onTestFinished(session.dispose);
  click('Distance Run');
  click('Play');
  act(() => {
    session.view.launch();
    for (let i = 0; i < 70; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
    hud.publish(session.run.hud());
  });
  const paid = session.view.earned.value;
  expect(paid).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Main menu' })).toBeNull();
  click('Pause');
  expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull();
  click('Main menu');
  click('Distance Run');
  expect(ui.runId.value).toBe(1);
  expect(session.view.career.value.cash).toBe(paid);
  const restored = createArcSession(world, createUiStateStore());
  expect(restored.view.career.value.cash).toBe(paid);
  restored.dispose();
});

it('switches practice options independently and returns to earning on the next retry', ({
  onTestFinished,
}) => {
  const { session } = setup();
  onTestFinished(session.dispose);
  const flip = (name: string) => fireEvent.click(screen.getByRole('switch', { name }));
  const finish = () =>
    act(() => {
      session.view.launch();
      for (let i = 0; i < 900 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
      for (let i = 0; i < 2 + GAME_CONFIG.distanceImpact.durationS / 0.05; i++)
        session.presentationDelta(0.05, true);
    });
  click('Distance Run');
  flip('Test upgrades & rockets');
  expect(session.run.levels.controls).toBe(0);
  fireEvent.input(screen.getByRole('slider', { name: 'Controls level' }), { target: { value: '40' } });
  expect(session.run.levels.controls).toBe(40);
  const rocket = screen.getByRole('combobox', { name: 'Practice rocket' });
  expect(rocket.closest('.garage__vehicle')).toBeTruthy();
  expect(screen.getAllByRole('option')).toHaveLength(5);
  fireEvent.change(rocket, { target: { value: '4' } });
  expect(session.run.vehicle).toBe(4);
  expect(session.run.levels.controls).toBe(40);
  flip('Unlimited fuel');
  flip('Test upgrades & rockets');
  expect(session.run.vehicle).toBe(0);
  expect(rocket.isConnected).toBe(false);
  expect(session.run.levels.controls).toBe(0);
  expect(session.run.unlimitedFuel).toBe(true);
  click('Play');
  expect(screen.getByText('Practice')).toBeTruthy();
  expect(screen.getByRole('meter', { name: 'Unlimited fuel' })).toBeTruthy();
  finish();
  const result = session.run;
  expect(screen.getByText('No payout')).toBeTruthy();
  expect(session.view.distance.value).toBeGreaterThan(0);
  expect(button('Workshop').getAttribute('aria-pressed')).toBe('true');
  flip('Unlimited fuel');
  expect(session.run).toBe(result);
  expect(screen.getByText('No payout')).toBeTruthy();
  expect(localStorage.length).toBe(0);
  click('Retry');
  expect(session.view.runPractice.value).toBe(false);
  expect(session.run.unlimitedFuel).toBe(false);
  finish();
  const paid = session.view.earned.value;
  expect(paid).toBeGreaterThan(0);
  const real = localStorage.getItem('missile-launcher:career:v1');
  expect(button('Workshop').getAttribute('aria-pressed')).toBe('true');
  flip('Test upgrades & rockets');
  click('Increase Structure');
  click('Increase Structure');
  expect(button('Increase Structure').hasAttribute('disabled')).toBe(true);
  expect(session.view.earned.value).toBe(paid);
  expect(screen.queryByText('No payout')).toBeNull();
  click('Retry');
  expect(session.run.levels.structure).toBe(2);
  finish();
  expect(screen.getByText('No payout')).toBeTruthy();
  expect(localStorage.getItem('missile-launcher:career:v1')).toBe(real);
  click('Main menu');
  click('Distance Run');
  expect(session.view.practice.value).toBe(false);
  expect(session.run.levels.structure).toBe(0);
  expect(session.view.career.value.cash).toBe(paid);
});

it('allows exact independent test levels without buying or overwriting any upgrades', ({
  onTestFinished,
}) => {
  const levels = { warhead: 2, radius: 3, fuel: 8, propulsion: 20, controls: 14, structure: 1, income: 10 };
  const saved = JSON.stringify({ version: 4, vehicle: 2, cash: 92, best: 211, levels });
  const key = 'missile-launcher:career:v1';
  localStorage.setItem(key, saved);
  const { session } = setup();
  onTestFinished(session.dispose);
  click('Distance Run');
  const edit = screen.getByRole('switch', { name: 'Test upgrades & rockets' });
  expect(screen.queryByText('Max all upgrades')).toBeNull();
  expect(screen.queryByRole('slider')).toBeNull();
  fireEvent.click(edit);
  expect(screen.getAllByRole('slider')).toHaveLength(7);
  for (const [track, level] of Object.entries(levels)) {
    const name = track[0]!.toUpperCase() + track.slice(1);
    const range = screen.getByRole('slider', { name: name + ' level' }) as HTMLInputElement;
    expect([range.min, range.max, range.step, range.value]).toEqual([
      '0',
      track === 'structure' ? '2' : '40',
      '1',
      String(level),
    ]);
    click('Decrease ' + name);
    expect(range.value).toBe(String(level - 1));
    click('Increase ' + name);
    expect(range.value).toBe(String(level));
    fireEvent.input(range, { target: { value: '0' } });
    expect(button('Decrease ' + name).hasAttribute('disabled')).toBe(true);
    fireEvent.input(range, { target: { value: String(level - 1) } });
  }
  expect(session.run.levels).toEqual({
    warhead: 1,
    radius: 2,
    fuel: 7,
    propulsion: 19,
    controls: 13,
    structure: 0,
    income: 9,
  });
  expect(screen.getByText('Pitch control')).toBeTruthy();
  expect(screen.getByText('$0.19/m')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Upgrade / })).toBeNull();
  fireEvent.click(edit);
  expect(screen.queryByRole('slider')).toBeNull();
  expect(session.run.levels).toEqual(levels);
  expect(localStorage.getItem(key)).toBe(saved);
});

it.for(['basic', 'full'])('hides development shortcuts in %s portal builds', (mode, { onTestFinished }) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const { session } = setup();
  onTestFinished(() => session.dispose());
  click('Distance Run');
  expect(screen.queryByText('Test upgrades & rockets')).toBeNull();
  expect(session.view.skipTo).toBeUndefined();
  expect(session.view.setTestUpgrades(true)).toBe(false);
  expect(session.view.setUnlimitedFuel(true)).toBe(false);
});
