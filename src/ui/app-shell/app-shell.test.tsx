// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import type { HudView } from '@/ui/hud';
import { AppShell } from './app-shell';
import type { CrashCause, ScreenId, SettingsView, UiActions, UiStateView } from './types';

afterEach(cleanup);

function setup(start: ScreenId) {
  const ui = {
    screen: signal<ScreenId>(start),
    crashCause: signal<CrashCause | null>(null),
    settingsReturn: signal<ScreenId>('menu'),
  } satisfies UiStateView;
  const actions: UiActions = {
    play: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    restart: vi.fn(),
    openSettings: vi.fn(),
    closeSettings: vi.fn(),
    toMenu: vi.fn(),
  };
  const hud: HudView = {
    speedMps: signal(0),
    altitudeM: signal(0),
    fuelFraction: signal(1),
    throttle: signal(0),
    gLoad: signal(1),
    phase: signal('prelaunch'),
    fps: signal(0),
  };
  const settings = { settings: signal<Settings>(DEFAULT_SETTINGS), update: vi.fn(), reset: vi.fn() } satisfies SettingsView;
  render(<AppShell ui={ui} actions={actions} hud={hud} settings={settings} />);
  return { ui, actions, settings };
}

describe('AppShell', () => {
  it('updates pause hints from live keyboard and gamepad settings', () => {
    const { settings } = setup('paused');
    const table = screen.getByRole('table', { name: /controls/i });
    expect(table.textContent).toContain('Space');
    act(() => {
      settings.settings.value = {
        ...DEFAULT_SETTINGS,
        keyboard: { ...DEFAULT_SETTINGS.keyboard, launch: 'KeyL' },
        gamepad: { ...DEFAULT_SETTINGS.gamepad, launch: 5 },
      };
    });
    const row = screen.getByRole('row', { name: /launch/i });
    expect(row.textContent).toContain('L');
    expect(row.textContent).toContain('RB');
    expect(row.textContent).not.toContain('Space');
  });
  it('shows the main menu and starts play', () => {
    const { actions } = setup('menu');
    expect(screen.getByRole('region', { name: /main menu/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    expect(actions.play).toHaveBeenCalled();
  });

  it('shows only the HUD in flight', () => {
    const { actions } = setup('flight');
    expect(screen.getByRole('group', { name: 'Speed' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(actions.pause).toHaveBeenCalled();
  });

  it('switches screens when the signal changes', () => {
    const { ui } = setup('flight');
    act(() => {
      ui.screen.value = 'paused';
    });
    expect(screen.getByRole('dialog', { name: /paused/i })).toBeTruthy();
    act(() => {
      ui.crashCause.value = 'terrain';
      ui.screen.value = 'crashed';
    });
    expect(screen.getByText('GROUND IMPACT')).toBeTruthy();
  });

  it('settings screen writes through settings.update and closes', () => {
    const { settings, actions } = setup('settings');
    fireEvent.click(screen.getByRole('switch', { name: /invert y/i }));
    expect(settings.update).toHaveBeenCalledWith({ invertY: true });
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(actions.closeSettings).toHaveBeenCalled();
  });
});
