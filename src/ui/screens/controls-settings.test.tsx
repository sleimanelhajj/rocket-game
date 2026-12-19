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
it('shows only pointer flight controls and retained sensitivity on desktop', () => {
  const { settings } = setup();
  expect(screen.queryByText(/left click|right click|throttle mode/i)).toBeNull();
  expect(screen.getByText('Automatic full power')).toBeTruthy();
  expect(screen.queryByText(/keyboard|gamepad|gyro|mouse steering|roll sensitivity/i)).toBeNull();
  fireEvent.input(screen.getByLabelText(/mouse sensitivity/i), { target: { value: '0.009' } });
  fireEvent.input(screen.getByLabelText(/yaw sensitivity/i), { target: { value: '2' } });
  expect(screen.queryByRole('radio', { name: /steps/i })).toBeNull();
  expect(settings.value).toMatchObject({ mouseSensitivity: 0.009, yawSensitivity: 2 });
});

it('switches steering without hiding shared mouse controls', () => {
  const { settings } = setup();
  fireEvent.click(screen.getByRole('radio', { name: 'WASD' }));
  expect(settings.value.steering).toBe('wasd');
  expect(screen.queryByLabelText(/mouse sensitivity/i)).toBeNull();
  expect(screen.getByText(/W.*S.*pitch/i)).toBeTruthy();
  expect(screen.getByText('Automatic full power')).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: 'Mouse' }));
  expect(screen.getByLabelText(/mouse sensitivity/i)).toBeTruthy();
});

it('requests gyro access only for enabling, and honours a later disable', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const request = vi.fn(async () => true);
  const { settings } = setup(request);
  expect(screen.getByText('Drag anywhere to steer')).toBeTruthy();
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

it('declines tilt on denied permission on touch screens', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { settings } = setup(async () => false);
  expect(screen.queryByLabelText(/mouse sensitivity/i)).toBeNull();
  fireEvent.click(screen.getByRole('switch', { name: /gyro/i }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(settings.value.gyroEnabled).toBe(false);
});

it('offers wheel roll in desktop controls', () => {
  const { settings } = setup();
  fireEvent.click(screen.getByRole('switch', { name: /mouse wheel roll/i }));
  expect(settings.value.mouseWheelRoll).toBe(true);
});
