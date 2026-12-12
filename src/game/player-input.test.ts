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
  const settings = signal<Settings>(DEFAULT_SETTINGS);
  const held = new Set<number>();
  const canvas = document.createElement('canvas');
  const input = createPlayerInput(canvas, canvas, ui, settings, () => ({
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), value: Number(held.has(i)) })),
  }));
  cleanups.push(input.dispose);
  const key = (code: string, opts: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...opts }));
  const tick = () => input.sample(1 / 60);
  return { ui, settings, held, key, tick, canvas };
}
it('does not intercept menu keys, preserves throttle and uses live pause and launch after editing', () => {
  const { ui, settings, key, tick } = fixture();
  expect(key('Space')).toBe(true);
  ui.play();
  key('KeyF');
  const before = tick()?.throttle;
  expect(before).toBeLessThan(1);
  key('KeyP');
  expect(tick()).toBeNull();
  ui.openSettings();
  settings.value = {
    ...settings.value,
    keyboard: { ...settings.value.keyboard, pause: 'KeyM', launch: 'KeyL' },
  };
  key('Escape');
  expect(ui.screen.value).toBe('settings');
  ui.closeSettings();
  key('KeyP');
  key('KeyM', { repeat: true });
  expect(ui.screen.value).toBe('paused');
  key('KeyM');
  expect(tick()).toMatchObject({ throttle: before, launch: false });
  key('KeyL');
  expect(tick()?.launch).toBe(true);
  key('KeyM', { ctrlKey: true });
  expect(ui.screen.value).toBe('flight');
});
it('debounces gamepad pause and does not launch from a held capture button', () => {
  const { ui, settings, held, tick } = fixture();
  settings.value = { ...settings.value, gamepad: { ...settings.value.gamepad, pause: 8, launch: 5 } };
  held.add(5);
  ui.play();
  expect(tick()?.launch).toBe(false);
  held.clear();
  tick();
  held.add(5);
  expect(tick()?.launch).toBe(true);
  held.add(8);
  expect(tick()).toBeNull();
  expect(tick()).toBeNull();
  held.clear();
  tick();
  held.add(8);
  tick();
  expect(ui.screen.value).toBe('flight');
});
it('only requests mouse lock when enabled and flying', () => {
  const { ui, settings, canvas } = fixture();
  canvas.requestPointerLock = vi.fn().mockResolvedValue(undefined);
  ui.play();
  canvas.click();
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  settings.value = { ...settings.value, mouseEnabled: true };
  canvas.click();
  ui.pause();
  canvas.click();
  expect(canvas.requestPointerLock).toHaveBeenCalledTimes(1);
});
it('continues with keyboard controls if the browser blocks the gamepad API', () => {
  const ui = createUiStateStore();
  const canvas = document.createElement('canvas');
  const pad = vi.fn(() => {
    throw new DOMException('Disabled', 'SecurityError');
  });
  vi.stubGlobal('navigator', { getGamepads: pad });
  try {
    const input = createPlayerInput(canvas, canvas, ui, signal(DEFAULT_SETTINGS));
    cleanups.push(input.dispose);
    ui.play();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(input.sample(1 / 60)?.pitch).toBe(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
it('calibrates gyro in flight and honors disabling it on resume', () => {
  const { ui, settings, tick } = fixture();
  const tilt = (gamma: number) =>
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma }));
  settings.value = { ...settings.value, gyroEnabled: true };
  ui.play();
  tilt(10);
  expect(tick()?.yaw).toBe(0);
  tilt(35);
  expect(tick()?.yaw).toBe(1);
  ui.pause();
  settings.value = { ...settings.value, gyroEnabled: false };
  ui.resume();
  tilt(0);
  tilt(25);
  expect(tick()?.yaw).toBe(0);
});
it('uses the same connected standard pad as the remapping dialog', () => {
  const ui = createUiStateStore();
  const canvas = document.createElement('canvas');
  const pad = { axes: [1, 0, 0, 0], buttons: [], connected: true };
  vi.stubGlobal('navigator', {
    getGamepads: () => [
      { ...pad, mapping: '' },
      { ...pad, mapping: 'standard', axes: [-1, 0, 0, 0] },
    ],
  });
  try {
    const input = createPlayerInput(canvas, canvas, ui, signal(DEFAULT_SETTINGS));
    cleanups.push(input.dispose);
    ui.play();
    expect(input.sample(1 / 60)?.yaw).toBe(-1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps the existing touch zone and keyboard pause behaviour on sandbox Play', () => {
  const { ui, canvas, tick, settings, key } = fixture();
  settings.value = { ...DEFAULT_SETTINGS, keyboard: { ...DEFAULT_SETTINGS.keyboard, pause: 'Tab' } };
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 500);
  ui.play();
  canvas.dispatchEvent(
    new PointerEvent('pointerdown', {
      pointerType: 'touch',
      pointerId: 1,
      clientX: 700,
      clientY: 430,
    }),
  );
  expect(tick()?.launch).toBe(true);
  expect(tick()?.launch).toBe(false);
  const slider = document.createElement('input');
  slider.type = 'range';
  document.body.appendChild(slider);
  cleanups.push(() => slider.remove());
  slider.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true, cancelable: true }));
  expect(tick()?.yaw).toBe(1);
  key('Tab');
  expect(ui.screen.value).toBe('paused');
  key('Tab');
  expect(ui.screen.value).toBe('flight');
});

it('disables the sandbox launch hit area only in Distance Run, keeping the touch stick and throttle', () => {
  const { ui, canvas, tick } = fixture();
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 500);
  const point = (type: string, pointerId: number, clientX: number, clientY: number) =>
    canvas.dispatchEvent(
      new PointerEvent(type, { pointerId, clientX, clientY, pointerType: 'touch', cancelable: true }),
    );
  ui.openGarage();
  ui.play();
  expect(point('pointerdown', 1, 700, 430)).toBe(true);
  point('pointerdown', 2, 900, 75);
  point('pointerdown', 3, 150, 300);
  point('pointermove', 3, 150, 240);
  expect(tick()).toMatchObject({ launch: false, throttle: 1, pitch: 1 });
  point('pointermove', 2, 900, 200);
  expect(tick()?.throttle).toBeCloseTo(0.5);
  point('pointermove', 2, 900, 325);
  expect(tick()?.throttle).toBe(0);
  ui.pause();
  ui.toMenu();
  ui.play();
  point('pointerdown', 4, 700, 430);
  expect(tick()?.launch).toBe(true);
});

it('keeps the focused range keyboard accessible without swallowing the default launch action', () => {
  const { ui, settings, tick, key } = fixture();
  const slider = document.createElement('input');
  slider.type = 'range';
  document.body.appendChild(slider);
  cleanups.push(() => slider.remove());
  const adjust = (code: string) =>
    slider.dispatchEvent(
      new KeyboardEvent('keydown', {
        code,
        key: code,
        bubbles: true,
        cancelable: true,
      }),
    );
  ui.openGarage();
  ui.play();
  slider.focus();
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    expect(adjust(code)).toBe(true);
    expect(tick()).toMatchObject({ pitch: 0, yaw: 0 });
  }
  expect(adjust('Space')).toBe(false);
  expect(tick()?.launch).toBe(true);
  for (const pause of ['Home', 'End', 'PageUp', 'PageDown', 'ArrowUp']) {
    settings.value = { ...DEFAULT_SETTINGS, keyboard: { ...DEFAULT_SETTINGS.keyboard, pause } };
    expect(adjust(pause)).toBe(true);
    expect(ui.screen.value).toBe('flight');
  }
  slider.blur();
  key('ArrowUp');
  expect(ui.screen.value).toBe('paused');
});

it.each(['Tab', 'Space', 'Enter', 'NumpadEnter'])(
  'preserves dialog key %s in paused Distance Run',
  (pause) => {
    const { ui, settings, key } = fixture();
    settings.value = {
      ...DEFAULT_SETTINGS,
      keyboard: { ...DEFAULT_SETTINGS.keyboard, pause, launch: 'KeyL' },
    };
    ui.openGarage();
    ui.play();
    expect(key(pause)).toBe(false);
    expect(ui.screen.value).toBe('paused');
    expect(key(pause)).toBe(true);
    expect(ui.screen.value).toBe('paused');
    key('Escape');
    expect(ui.screen.value).toBe('flight');
  },
);

it('keeps activation and navigation on focused buttons instead of launching or resuming', () => {
  const { ui, settings, tick } = fixture();
  settings.value = { ...DEFAULT_SETTINGS, keyboard: { ...DEFAULT_SETTINGS.keyboard, pause: 'Tab' } };
  const button = document.createElement('button');
  document.body.appendChild(button);
  cleanups.push(() => button.remove());
  const press = (code: string) =>
    button.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
  ui.play();
  button.focus();
  expect(press('Space')).toBe(true);
  expect(tick()?.launch).toBe(false);
  ui.pause();
  expect(press('Tab')).toBe(true);
  expect(ui.screen.value).toBe('paused');
});
