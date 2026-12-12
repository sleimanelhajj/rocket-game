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
