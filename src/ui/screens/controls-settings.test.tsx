// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { SettingsScreen } from './settings-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(requestGyro?: () => Promise<boolean>) {
  const settings = signal<Settings>(DEFAULT_SETTINGS);
  const save = vi.fn((patch: Partial<Settings>) => {
    settings.value = { ...settings.value, ...patch };
  });
  render(
    <SettingsScreen
      settings={settings}
      onChange={save}
      onReset={vi.fn()}
      onBack={vi.fn()}
      requestGyro={requestGyro}
    />,
  );
  return { settings, save };
}

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const key = (code: string, ctrlKey = false) => fireEvent.keyDown(window, { code, key: code, ctrlKey });

it('rejects Ctrl, shortcuts and unknown codes, cancels on Escape, then captures a physical key', () => {
  const { settings, save } = setup();
  click(/pitch up keyboard/i);
  expect(screen.getByText(/press a key/i)).toBeTruthy();
  key('ControlLeft');
  key('KeyW', true);
  key('Nonexistent');
  expect(screen.getByRole('alert')).toBeTruthy();
  key('Escape');
  expect(save).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
  click(/pitch up keyboard/i);
  key('KeyT');
  expect(settings.value.keyboard.pitchUp).toBe('KeyT');
  expect(screen.queryByRole('dialog')).toBeNull();
  key('KeyM');
  expect(save).toHaveBeenCalledTimes(1);
});

it('requires consent before swapping and restores a displaced default on reset', () => {
  const { settings, save } = setup();
  click(/pitch up keyboard/i);
  key('KeyS');
  expect(screen.getByRole('alert').textContent).toContain('Pitch down');
  click(/cancel/i);
  expect(save).not.toHaveBeenCalled();
  click(/pitch up keyboard/i);
  key('KeyS');
  click(/^swap$/i);
  expect(settings.value.keyboard).toMatchObject({ pitchDown: 'KeyW', pitchUp: 'KeyS' });
  click(/reset pitch up/i);
  expect(settings.value.keyboard).toEqual(DEFAULT_SETTINGS.keyboard);
});

it('ignores held controller buttons, swaps on a new press, and resets both maps', () => {
  const { settings } = setup();
  let pressed = 0;
  const getGamepads = () => [
    {
      mapping: 'standard',
      connected: true,
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === pressed })),
    },
  ];
  vi.stubGlobal('navigator', { getGamepads });
  let poll: FrameRequestCallback = () => undefined;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    poll = cb;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  click(/pause gamepad/i);
  act(() => poll(0));
  expect(screen.queryByRole('alert')).toBeNull();
  pressed = -1;
  act(() => poll(1));
  pressed = 0;
  act(() => poll(2));
  click(/^swap$/i);
  expect(settings.value.gamepad).toMatchObject({ pause: 0, launch: 9 });
  click(/pause keyboard/i);
  key('KeyB');
  click(/reset all bindings/i);
  expect(settings.value.keyboard).toEqual(DEFAULT_SETTINGS.keyboard);
  expect(settings.value.gamepad).toEqual(DEFAULT_SETTINGS.gamepad);
});

it.each([
  {},
  {
    getGamepads: () => {
      throw new DOMException('Permission denied');
    },
  },
])('keeps gamepad capture cancellable without browser permission', (browser) => {
  const { save } = setup();
  vi.stubGlobal('navigator', browser);
  click(/pause gamepad/i);
  expect(screen.getByRole('alert').textContent).toMatch(/unavailable/i);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it('accepts Tab as a binding and resets an individual action on both devices', () => {
  const { settings } = setup();
  click(/roll right keyboard/i);
  key('Tab');
  expect(settings.value.keyboard.rollRight).toBe('Tab');
  click(/reset roll right/i);
  expect(settings.value.keyboard.rollRight).toBe('KeyE');
});

it('requests gyro access only for enabling, and honours a later disable', async () => {
  const request = vi.fn(async () => true);
  const { settings } = setup(request);
  const toggle = screen.getByRole('switch', { name: /gyro/i });
  await act(async () => {
    fireEvent.click(toggle);
  });
  expect(settings.value.gyroEnabled).toBe(true);
  fireEvent.click(toggle);
  expect(settings.value.gyroEnabled).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
});

it('navigates from the sticky shortcut to the controls section', () => {
  setup();
  click(/^controls$/i);
  expect(document.activeElement?.classList.contains('controls-section')).toBe(true);
});

it('updates steering controls and declines tilt on denied permission', async () => {
  const { settings } = setup(async () => false);
  fireEvent.click(screen.getByRole('switch', { name: /mouse steering/i }));
  fireEvent.input(screen.getByLabelText(/mouse sensitivity/i), { target: { value: '0.009' } });
  fireEvent.input(screen.getByLabelText(/roll sensitivity/i), { target: { value: '1.75' } });
  fireEvent.input(screen.getByLabelText(/yaw sensitivity/i), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('radio', { name: /steps/i }));
  fireEvent.click(screen.getByRole('switch', { name: /gyro/i }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(settings.value).toMatchObject({
    mouseEnabled: true,
    mouseSensitivity: 0.009,
    pitchSensitivity: 1,
    yawSensitivity: 2,
    rollSensitivity: 1.75,
    gyroEnabled: false,
    throttleMode: 'steps',
  });
});

it('warns before taking a secondary alias and keeps the original primary', () => {
  const { settings, save } = setup();
  click(/pause keyboard/i);
  key('ArrowUp');
  expect(screen.getByRole('alert').textContent).toContain('Pitch up');
  expect(save).not.toHaveBeenCalled();
  click(/^move$/i);
  expect(settings.value.keyboard).toMatchObject({ pause: 'ArrowUp', pitchUp: 'KeyW' });
});
