// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { CrashScreen, MainMenu, PauseMenu, SettingsScreen } from './index';

afterEach(cleanup);

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('MainMenu', () => {
  it('fires play and settings', () => {
    const onPlay = vi.fn();
    const onSettings = vi.fn();
    render(<MainMenu onPlay={onPlay} onSettings={onSettings} />);
    click(/play/i);
    click(/settings/i);
    expect(onPlay).toHaveBeenCalled();
    expect(onSettings).toHaveBeenCalled();
  });
});

describe('PauseMenu', () => {
  it('wires every action and resumes on Escape', () => {
    const p = { onResume: vi.fn(), onRestart: vi.fn(), onSettings: vi.fn(), onQuit: vi.fn() };
    render(<PauseMenu {...p} />);
    click(/resume/i);
    click(/restart/i);
    click(/settings/i);
    click(/main menu/i);
    fireEvent.keyDown(screen.getByRole('dialog', { name: /paused/i }), { key: 'Escape' });
    expect(p.onResume).toHaveBeenCalledTimes(2);
    expect(p.onRestart).toHaveBeenCalled();
    expect(p.onSettings).toHaveBeenCalled();
    expect(p.onQuit).toHaveBeenCalled();
  });
});

describe('CrashScreen', () => {
  it('shows the cause and wires buttons', () => {
    const onRestart = vi.fn();
    const onMenu = vi.fn();
    render(<CrashScreen cause="water" onRestart={onRestart} onMenu={onMenu} />);
    expect(screen.getByText('WATER IMPACT')).toBeTruthy();
    click(/restart/i);
    click(/main menu/i);
    expect(onRestart).toHaveBeenCalled();
    expect(onMenu).toHaveBeenCalled();
  });

  it('falls back to a generic title for unknown causes', () => {
    render(<CrashScreen cause="gremlins" onRestart={() => undefined} onMenu={() => undefined} />);
    expect(screen.getByText('MISSION FAILED')).toBeTruthy();
  });
});

describe('SettingsScreen', () => {
  function setup(initial: Partial<Settings> = {}) {
    const settings = signal<Settings>({ ...DEFAULT_SETTINGS, ...initial });
    const onChange = vi.fn((patch: Partial<Settings>) => {
      settings.value = { ...settings.value, ...patch };
    });
    const onReset = vi.fn();
    const onBack = vi.fn();
    render(<SettingsScreen settings={settings} onChange={onChange} onReset={onReset} onBack={onBack} />);
    return { settings, onChange, onReset, onBack };
  }

  it('can lock resolution without changing the selected cap', () => {
    const { settings } = setup({ graphicsQuality: 'high', graphicsOverrides: { renderScale: 1 } });
    const toggle = screen.getByRole('switch', { name: /adaptive resolution/i });
    fireEvent.click(toggle);
    expect(settings.value.graphicsOverrides).toEqual({ renderScale: 1, adaptiveResolution: false });
    fireEvent.click(toggle);
    expect(settings.value.graphicsOverrides).toEqual({ renderScale: 1 });
  });

  it('changes graphics quality', () => {
    const { onChange, settings } = setup();
    const preset = screen.getByRole('radiogroup', { name: /graphics preset/i });
    fireEvent.click(within(preset).getByRole('radio', { name: 'Ultra' }));
    expect(onChange).toHaveBeenCalledWith({ graphicsQuality: 'ultra', graphicsOverrides: {} });
    expect(settings.value.graphicsQuality).toBe('ultra');
  });

  it('per-option changes become overrides and mark the preset customised; picking a preset clears them', () => {
    const { settings } = setup({ graphicsQuality: 'high' });
    fireEvent.click(screen.getByRole('switch', { name: /clouds/i }));
    expect(settings.value.graphicsOverrides).toEqual({ clouds: false });
    expect(screen.getByRole('radiogroup', { name: /customised/i })).toBeTruthy();
    const shadows = screen.getByRole('radiogroup', { name: /shadows/i });
    fireEvent.click(within(shadows).getByRole('radio', { name: 'Off' }));
    expect(settings.value.graphicsOverrides).toEqual({ clouds: false, shadowQuality: 'off' });
    const preset = screen.getByRole('radiogroup', { name: /graphics preset/i });
    fireEvent.click(within(preset).getByRole('radio', { name: 'High' }));
    expect(settings.value.graphicsOverrides).toEqual({});
  });

  it('toggles invert Y and show FPS', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('switch', { name: /invert y/i }));
    fireEvent.click(screen.getByRole('switch', { name: /show fps/i }));
    expect(onChange).toHaveBeenCalledWith({ invertY: true });
    expect(onChange).toHaveBeenCalledWith({ showFps: true });
  });

  it('changes sensitivity and volume sliders', () => {
    const { onChange } = setup();
    fireEvent.input(screen.getByLabelText(/pitch sensitivity/i), { target: { value: '1.5' } });
    fireEvent.input(screen.getByLabelText(/master volume/i), { target: { value: '0.25' } });
    expect(onChange).toHaveBeenCalledWith({ pitchSensitivity: 1.5 });
    expect(onChange).toHaveBeenCalledWith({ masterVolume: 0.25 });
  });

  it('changes the effects, ambience and reduced motion settings independently', () => {
    const { settings } = setup();
    fireEvent.input(screen.getByLabelText(/effects volume/i), { target: { value: '0.6' } });
    fireEvent.input(screen.getByLabelText(/ambience volume/i), { target: { value: '0.15' } });
    fireEvent.click(screen.getByRole('switch', { name: /reduce motion/i }));
    expect(settings.value).toMatchObject({
      masterVolume: 0.8,
      effectsVolume: 0.6,
      ambienceVolume: 0.15,
      reducedMotion: true,
    });
  });

  it('changes units', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('radio', { name: /imperial/i }));
    expect(onChange).toHaveBeenCalledWith({ units: 'imperial' });
  });

  it('back and reset', () => {
    const { onBack, onReset } = setup();
    click(/back/i);
    click(/reset defaults/i);
    expect(onBack).toHaveBeenCalled();
    expect(onReset).toHaveBeenCalled();
  });
});
