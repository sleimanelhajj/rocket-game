// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { MainMenu, PauseMenu, SettingsScreen } from './index';

afterEach(cleanup);

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('MainMenu', () => {
  it.each(['basic', 'full', 'standalone'])('respects the %s startup focus policy', (mode) => {
    vi.stubEnv('VITE_CRAZYGAMES', mode);
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const play = vi.fn();
    render(<MainMenu firstPlay={play} onDistance={vi.fn()} onSettings={vi.fn()} />);
    const button = screen.getByRole('button', { name: /Play.*Rockets/ });
    expect(button.hasAttribute('autofocus')).toBe(mode === 'standalone');
    fireEvent.click(button);
    expect(play).toHaveBeenCalledOnce();
  });

  it('fires Distance Run and settings', () => {
    const onDistance = vi.fn();
    const onSettings = vi.fn();
    render(<MainMenu onDistance={onDistance} onSettings={onSettings} />);
    click(/distance run/i);
    click(/settings/i);
    expect(onDistance).toHaveBeenCalled();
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

  it('suggests a lower preset without writing settings and hides it when selected', () => {
    const cpu = vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(6);
    onTestFinished(() => cpu.mockRestore());
    const { settings, onChange } = setup({ graphicsQuality: 'high' });
    expect(screen.getByText(/for smoother play on this device, try medium/i)).toBeTruthy();
    expect(settings.value.graphicsQuality).toBe('high');
    expect(onChange).not.toHaveBeenCalled();
    const preset = screen.getByRole('radiogroup', { name: /graphics preset/i });
    fireEvent.click(within(preset).getByRole('radio', { name: 'Medium' }));
    expect(screen.queryByText(/for smoother play/i)).toBeNull();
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
