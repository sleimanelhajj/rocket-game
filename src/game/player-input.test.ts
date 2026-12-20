// @vitest-environment jsdom
import { signal } from '@preact/signals';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { createUiStateStore } from './stores';
import { createPlayerInput } from './player-input';

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((fn) => fn()));
function fixture() {
  const ui = createUiStateStore();
  const settings = signal<Settings>({ ...DEFAULT_SETTINGS, mouseEnabled: false, gyroEnabled: true });
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 600);
  let pad = false;
  const input = createPlayerInput(canvas, canvas, ui, settings, () => pad);
  cleanups.push(input.dispose);
  const point = (type: string, x = 500, y = 300, button = -1) =>
    canvas.dispatchEvent(
      new PointerEvent(type, { pointerType: 'mouse', clientX: x, clientY: y, button, cancelable: true }),
    );
  return {
    ui,
    settings,
    canvas,
    point,
    tick: (dt = 1 / 60) => input.sample(dt),
    onPad: (v: boolean) => (pad = v),
  };
}
it('ignores keyboard, gamepad, desktop tilt and legacy mouse disable preferences', () => {
  const { ui, point, tick } = fixture();
  const getGamepads = vi.fn();
  vi.stubGlobal('navigator', { getGamepads });
  cleanups.push(() => vi.unstubAllGlobals());
  ui.openGarage();
  ui.play();
  for (const code of ['Space', 'KeyW', 'KeyD', 'KeyF', 'KeyP', 'Escape'])
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  for (const gamma of [0, 35])
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma }));
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0, roll: 0, throttle: 1, launch: false });
  expect(getGamepads).not.toHaveBeenCalled();
  point('pointermove', 700, 100);
  expect(tick()?.yaw).toBeGreaterThan(0);
});
it('ignores launch click jitter until deliberate movement, then allows the same coordinates', () => {
  const { ui, point, tick, onPad } = fixture();
  ui.openGarage();
  ui.play();
  onPad(true);
  const launch = document.body.appendChild(document.createElement('button'));
  launch.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', clientX: 780, clientY: 520 }));
  launch.remove();
  tick();
  onPad(false);
  point('pointermove', 780, 520);
  point('pointermove', 782, 519);
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0, roll: 0 });
  point('pointermove', 500, 100);
  expect(tick()?.pitch).toBeGreaterThan(0);
  point('pointermove', 780, 520);
  expect(tick()?.yaw).toBeGreaterThan(0);
});

it('isolates WASD from mouse aim and preserves thrust and roll', () => {
  const { ui, settings, point, canvas, tick, onPad } = fixture();
  settings.value = { ...settings.value, steering: 'wasd', mouseWheelRoll: true };
  const press = (code: string, repeat = false) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code, repeat }));
  ui.openGarage();
  ui.play();
  onPad(true);
  press('KeyA');
  onPad(false);
  press('KeyA', true);
  point('pointermove', 900, 500);
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0 });
  press('KeyW');
  press('KeyA');
  point('pointerdown', 500, 300, 2);
  canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
  expect(tick()).toMatchObject({ pitch: 1, yaw: -1, roll: 1, throttle: 1 });
  press('KeyD');
  press('KeyS');
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0 });
  for (const code of ['KeyW', 'KeyA']) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  expect(tick()).toMatchObject({ pitch: -1, yaw: 1 });
  window.dispatchEvent(new Event('blur'));
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0 });
  press('KeyS');
  ui.pause();
  ui.resume();
  expect(tick()?.pitch).toBe(0);
});

it('starts neutral, smooths steering, and recentres after a return or canvas exit', () => {
  const { ui, point, tick, onPad } = fixture();
  ui.openGarage();
  ui.play();
  onPad(true);
  point('pointermove', 900, 300);
  expect(tick()?.yaw).toBe(0);
  onPad(false);
  point('pointermove', 510, 300);
  expect(tick()?.yaw).toBe(0);
  point('pointermove', 900, 300);
  expect(tick()?.yaw).toBeGreaterThan(0);
  expect(tick()?.yaw).toBeLessThan(1);
  expect(tick(0.5)?.yaw).toBeCloseTo(1, 2);
  point('pointermove');
  expect(tick(1)?.yaw).toBe(0);
  point('pointermove', 500, 100);
  expect(tick()?.pitch).toBeGreaterThan(0);
  point('pointerleave');
  expect(tick()?.pitch).toBe(0);
});
it.each(['hold', 'steps'] as const)('ignores mouse thrust requests in legacy %s mode', (mode) => {
  const { ui, point, tick, settings, canvas } = fixture();
  settings.value = { ...settings.peek(), throttleMode: mode };
  ui.openGarage();
  ui.play();
  expect(point('contextmenu')).toBe(false);
  const click = (button: number) => {
    point('pointerdown', 500, 300, button);
    point('pointerup', 500, 300, button);
  };
  click(2);
  expect(tick()?.throttle).toBe(1);
  click(0);
  expect(tick()?.throttle).toBe(1);
  point('pointerdown', 500, 300, 2);
  const held = tick(0.43)?.throttle;
  expect(held).toBe(1);
  ui.pause();
  expect(point('contextmenu')).toBe(true);
  ui.resume();
  expect(tick(0.5)?.throttle).toBe(held);
  expect(document.pointerLockElement).not.toBe(canvas);
});

it.each([150, 900])('steers from canvas x=%i, ignores UI and releases on cancel', (x) => {
  const { ui, canvas, tick } = fixture();
  const button = document.createElement('button');
  canvas.append(button);
  const point = (type: string, y: number, target: HTMLElement = canvas) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        clientX: x,
        clientY: y,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true,
      }),
    );
  ui.openGarage();
  ui.play();
  expect(point('pointerdown', 300, button)).toBe(true);
  point('pointermove', 220);
  expect(tick()).toMatchObject({ pitch: 0, yaw: 0, launch: false, throttle: 1 });
  expect(point('pointerdown', 300)).toBe(false);
  point('pointermove', 220);
  expect(tick()).toMatchObject({ pitch: 1, yaw: 0, launch: false, throttle: 1 });
  point('pointercancel', 220);
  expect(tick()?.pitch).toBe(0);
  ui.pause();
  expect(tick()).toBeNull();
});

it('does not buffer launch or pause beneath the opening movie', () => {
  const ui = createUiStateStore();
  const active = signal(false);
  const canvas = document.createElement('canvas');
  const input = createPlayerInput(canvas, canvas, ui, signal(DEFAULT_SETTINGS), undefined, active);
  cleanups.push(input.dispose);
  ui.openGarage();
  ui.play();
  for (const code of ['Space', 'KeyP']) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  expect(ui.screen.peek()).toBe('flight');
  expect(input.sample(1 / 60)).toBeNull();
  active.value = true;
  expect(input.sample(1 / 60)?.launch).toBe(false);
});

it('isolates wheel roll to enabled airborne canvas input and cancels on reversal and pause', () => {
  const { ui, canvas, settings, tick, onPad, point } = fixture();
  const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) =>
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, deltaMode, ctrlKey, cancelable: true }));
  ui.openGarage();
  ui.play();
  expect(wheel(-100)).toBe(true);
  settings.value = { ...settings.peek(), mouseWheelRoll: true };
  onPad(true);
  expect(wheel(-100)).toBe(true);
  onPad(false);
  expect(wheel(-100, 0, true)).toBe(true);
  expect(tick()?.roll).toBe(0);
  point('pointermove', 560);
  point('pointerdown', 560, 300, 2);
  expect(wheel(-3, 1)).toBe(false);
  expect(tick()).toMatchObject({ roll: 1, throttle: 1 });
  expect(tick()?.yaw).toBeGreaterThan(0);
  wheel(100);
  expect(tick()?.roll).toBe(-1);
  for (let i = 0; i < 30; i++) tick();
  expect(tick()?.roll).toBe(0);
  wheel(-1, 2);
  ui.pause();
  expect(wheel(100)).toBe(true);
  ui.resume();
  expect(tick()?.roll).toBe(0);
});

it('gets useful steering from short moves and stops commanding immediately at centre', () => {
  const { ui, point, tick } = fixture();
  ui.openGarage();
  ui.play();
  point('pointermove', 560);
  expect(tick(0.1)?.yaw).toBeGreaterThan(0.35);
  point('pointermove');
  expect(tick()?.yaw).toBe(0);
});
it('accepts primary release only while flying over the game canvas and drops it on pause', () => {
  const ui = createUiStateStore(),
    canvas = document.createElement('canvas');
  const release = vi.fn();
  let pad = true;
  const input = createPlayerInput(
    canvas,
    canvas,
    ui,
    signal(DEFAULT_SETTINGS),
    () => pad,
    undefined,
    undefined,
    release,
  );
  cleanups.push(input.dispose);
  const press = (button = 0, pointerType = 'mouse') =>
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button, pointerType }));
  ui.openGarage();
  ui.play();
  press();
  pad = false;
  press(2);
  press(0, 'touch');
  expect(release).not.toHaveBeenCalled();
  press();
  expect(release).toHaveBeenCalledOnce();
  ui.pause();
  press();
  expect(release).toHaveBeenCalledOnce();
});
