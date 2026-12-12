// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { DEFAULT_CAREER, type Career } from '@/config/career';
import type { HudView } from '@/ui/hud';
import { AppShell } from './app-shell';
import type { CrashCause, ScreenId, SettingsView, UiActions, UiStateView } from './types';

afterEach(cleanup);

function setup(start: ScreenId, withCareer = false) {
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
  const hud = {
    speedMps: signal(0),
    altitudeM: signal(0),
    fuelFraction: signal(1),
    throttle: signal(0),
    gLoad: signal(1),
    phase: signal('prelaunch'),
    fps: signal(0),
  } satisfies HudView;
  const settings = {
    settings: signal<Settings>(DEFAULT_SETTINGS),
    update: vi.fn(),
    reset: vi.fn(),
  } satisfies SettingsView;
  const view = {
    active: signal(start !== 'menu'),
    openGarage: vi.fn(),
    career: signal<Career>(DEFAULT_CAREER),
    distance: signal(0),
    earned: signal(0),
    persistent: signal(true),
    angle: signal(20),
    setAngle: vi.fn(),
    launch: vi.fn(),
    buy: vi.fn(() => true),
    resetProgress: vi.fn(() => true),
    undoReset: vi.fn(() => true),
    canUndoReset: signal(false),
  };
  const rootPress = vi.fn();
  render(
    <div onPointerDown={rootPress}>
      <AppShell
        ui={ui}
        actions={actions}
        hud={hud}
        settings={settings}
        career={withCareer ? view : undefined}
        controlsSlot={<div>Touch throttle</div>}
      />
    </div>,
  );
  return { ui, actions, settings, hud, view, rootPress };
}

describe('Distance Run', () => {
  const button = (name: RegExp) => screen.getByRole('button', { name });
  it('offers a cash goal, ready purchases and completion as progress changes', () => {
    const { view } = setup('garage', true);
    expect(screen.getByText(/Fuel · \$100 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 71 };
    });
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(71);
    expect(screen.getByText(/Fuel · \$29 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 175 };
    });
    expect(screen.getByText('2 ready')).toBeTruthy();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        levels: { fuel: 3, propulsion: 3, controls: 3, structure: 1, income: 3 },
      };
    });
    expect(screen.getByText('All upgrades owned')).toBeTruthy();
  });

  it('requires confirmation in the garage, offers undo and keeps reset out of results', () => {
    const { view, ui } = setup('garage', true);
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 180, best: 72 };
    });
    fireEvent.click(button(/^reset$/i));
    expect(screen.queryByRole('button', { name: /play/i })).toBeNull();
    expect(document.activeElement).toBe(button(/cancel/i));
    fireEvent.keyDown(button(/cancel/i), { key: 'Escape' });
    expect(view.resetProgress).not.toHaveBeenCalled();
    fireEvent.click(button(/^reset$/i));
    fireEvent.click(button(/cancel/i));
    expect(view.resetProgress).not.toHaveBeenCalled();
    fireEvent.click(button(/^reset$/i));
    fireEvent.click(button(/^reset$/i));
    expect(view.resetProgress).toHaveBeenCalledOnce();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, best: 72 };
      view.canUndoReset.value = true;
    });
    fireEvent.click(button(/undo reset/i));
    expect(view.undoReset).toHaveBeenCalledOnce();
    act(() => {
      ui.screen.value = 'crashed';
    });
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
  });
  it('leaves Play intact and adds a separate route to the garage', () => {
    const { view, actions } = setup('menu', true);
    expect(screen.getByRole('heading', { name: 'Tactical Missile Launcher' })).toBeTruthy();
    fireEvent.click(button(/distance run/i));
    expect(view.openGarage).toHaveBeenCalledOnce();
    expect(actions.play).not.toHaveBeenCalled();
    fireEvent.click(button(/play/i));
    expect(actions.play).toHaveBeenCalledOnce();
  });
  it('shares live purchase limits, cash, records and navigation in the garage', () => {
    const { view, actions } = setup('garage', true);
    expect(screen.getByRole('heading', { name: /Distance run/i })).toBeTruthy();
    expect(screen.getByText(/horizontal fins.*pitch/i)).toBeTruthy();
    expect(button(/upgrade fuel/i).hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 350, best: 452 };
      view.persistent.value = false;
    });
    expect(screen.getByText('$350')).toBeTruthy();
    expect(screen.getByText('452 m')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/session/i);
    fireEvent.click(button(/upgrade fuel/i));
    expect(view.buy).toHaveBeenCalledWith('fuel');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, fuel: 3 } };
    });
    for (const [controls, reward] of [
      [1, /vertical fins.*yaw/i],
      [2, /wing.*glide/i],
    ] as const) {
      act(() => {
        view.career.value = { ...view.career.value, levels: { ...view.career.value.levels, controls } };
      });
      expect(screen.getByText(reward)).toBeTruthy();
    }
    expect(button(/fuel.*max/i).hasAttribute('disabled')).toBe(true);
    fireEvent.click(button(/main menu/i));
    fireEvent.click(button(/play/i));
    expect(actions.toMenu).toHaveBeenCalled();
    expect(actions.play).toHaveBeenCalled();
  });

  it.each(['garage', 'crashed'] as const)('shows the single Structure purchase in %s', (screenId) => {
    const { view } = setup(screenId, true);
    expect(screen.getByText('7 G → 9 G · One-time')).toBeTruthy();
    expect(screen.getByLabelText('Level 0 of 1')).toBeTruthy();
    const purchase = () => button(/^Upgrade Structure \$12,275$/);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 12274 };
    });
    expect(purchase().hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 12275 };
    });
    fireEvent.click(purchase());
    expect(view.buy).toHaveBeenCalledWith('structure');
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 20000,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(screen.getByLabelText('Level 1 of 1')).toBeTruthy();
    expect(screen.getByText('9 G')).toBeTruthy();
    const max = button(/^Upgrade Structure Max$/);
    expect(max.hasAttribute('disabled')).toBe(true);
    fireEvent.click(max);
    expect(view.buy).toHaveBeenCalledOnce();
  });

  it('shows live pad and flight values and keeps the launch panel separate from touch zones', () => {
    const { view, hud, ui, rootPress } = setup('flight', true);
    const angle = screen.getByRole('slider', { name: /angle/i }) as HTMLInputElement;
    expect([angle.min, angle.max, angle.step, angle.value]).toEqual(['0', '85', '1', '20']);
    expect(screen.getByText('Touch throttle')).toBeTruthy();
    fireEvent.pointerDown(button(/pause/i));
    fireEvent.pointerDown(angle);
    expect(rootPress).not.toHaveBeenCalled();
    fireEvent.input(angle, { target: { value: '35' } });
    expect(view.setAngle).toHaveBeenCalledWith(35);
    expect(button(/raise throttle/i).hasAttribute('disabled')).toBe(true);
    act(() => {
      hud.throttle.value = 1;
    });
    fireEvent.click(button(/launch/i));
    expect(view.launch).toHaveBeenCalled();
    act(() => {
      ui.screen.value = 'paused';
    });
    expect(screen.queryByRole('slider')).toBeNull();
    act(() => {
      ui.screen.value = 'flight';
      hud.phase.value = 'boost';
      view.distance.value = 175;
      view.earned.value = 350;
    });
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText('175 m')).toBeTruthy();
    expect(screen.getByText('+$350')).toBeTruthy();
  });

  it('warns only above the visible Structure limit and stays clear at maximum', () => {
    const { hud, view } = setup('flight', true);
    const reading = () => screen.getByRole('group', { name: 'G-load' }).textContent;
    act(() => {
      hud.gLoad.value = 7.04;
    });
    expect(reading()).toContain('7.0');
    expect(reading()).toContain('/ 7 G');
    expect(screen.queryByText('OVER LIMIT')).toBeNull();
    act(() => {
      hud.gLoad.value = 7.1;
    });
    expect(screen.getByText('OVER LIMIT')).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, structure: 1 } };
      hud.gLoad.value = 9;
    });
    expect(reading()).toContain('9.0');
    expect(reading()).toContain('/ 9 G');
    expect(screen.queryByText('OVER LIMIT')).toBeNull();
  });

  it.each(Array.from(['Tip lost', 'Fin lost', 'Fin lost', 'Wing lost'].entries()))(
    'names the lost part at Controls level %i in flight and on results',
    (controls, loss) => {
      const { view, ui, hud } = setup('flight', true);
      act(() => {
        view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls } };
        hud.phase.value = 'damaged';
        hud.throttle.value = 0.75;
      });
      expect(screen.getByText(loss.toUpperCase())).toBeTruthy();
      expect(screen.getByText('Touch throttle')).toBeTruthy();
      expect(screen.getByRole('meter', { name: 'Throttle' }).getAttribute('aria-valuenow')).toBe('75');
      act(() => {
        hud.throttle.value = 0.6;
      });
      expect(screen.getByRole('meter', { name: 'Throttle' }).getAttribute('aria-valuenow')).toBe('60');
      act(() => {
        ui.crashCause.value = 'structure';
        ui.screen.value = 'crashed';
      });
      expect(screen.getByText(loss)).toBeTruthy();
    },
  );

  it('preserves the finished loss when purchasing the next level and clears it on retry', () => {
    const { view, ui } = setup('flight', true);
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 8000,
        levels: { ...DEFAULT_CAREER.levels, controls: 2 },
      };
      ui.crashCause.value = 'structure';
      ui.screen.value = 'crashed';
    });
    expect(screen.getByText('Fin lost')).toBeTruthy();
    fireEvent.click(button(/upgrade controls/i));
    expect(view.buy).toHaveBeenCalledWith('controls');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 3 } };
    });
    expect(screen.getByText('Fin lost')).toBeTruthy();
    expect(screen.queryByText('Wing lost')).toBeNull();
    act(() => {
      ui.screen.value = 'flight';
      ui.crashCause.value = null;
    });
    expect(screen.queryByText(/lost/i)).toBeNull();
    act(() => {
      ui.screen.value = 'crashed';
      ui.crashCause.value = 'terrain';
    });
    expect(screen.queryByText(/lost/i)).toBeNull();
  });

  it('keeps damage and impact legible before the results appear', () => {
    const { hud } = setup('flight', true);
    act(() => {
      hud.fuelFraction.value = 0;
      hud.phase.value = 'damaged';
    });
    expect(screen.getByText('TIP LOST')).toBeTruthy();
    expect(screen.queryByText('FUEL CRITICAL')).toBeNull();
    act(() => {
      hud.phase.value = 'crashed';
    });
    expect(screen.getByText('IMPACT')).toBeTruthy();
    expect(screen.queryByText('FUEL CRITICAL')).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('keeps distance units consistent from the HUD through results and purchases', () => {
    const { view, settings, ui, hud } = setup('flight', true);
    act(() => {
      view.distance.value = 1000;
      view.earned.value = 2000;
      view.career.value = { ...DEFAULT_CAREER, cash: 2500, best: 1200 };
      hud.phase.value = 'crashed';
    });
    const readout = screen.getByRole('group', { name: 'This flight' });
    expect(readout.textContent).toContain('1,000 m');
    act(() => {
      settings.settings.value = { ...DEFAULT_SETTINGS, units: 'imperial' };
    });
    expect(readout.textContent).toContain('3,281 ft');
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    act(() => {
      ui.screen.value = 'crashed';
    });
    const summary = screen.getByRole('region', { name: 'Flight complete' });
    expect(summary.textContent).toContain('Distance');
    expect(summary.textContent).toContain('3,281 ft');
    expect(summary.textContent).toContain('Earned (USD)');
    expect(screen.getByText('3,937 ft')).toBeTruthy();
    expect(screen.getByText('$2,500')).toBeTruthy();
    fireEvent.click(button(/upgrade fuel/i));
    expect(view.buy).toHaveBeenCalledWith('fuel');
    act(() => {
      view.career.value = { ...view.career.value, cash: 2400 };
    });
    expect(screen.getByText('$2,400')).toBeTruthy();
    expect(summary.textContent).toContain('+$2,000');
  });

  it('focuses the result summary and suppresses held keys without blocking a deliberate retry', () => {
    const { actions, ui } = setup('flight', true);
    act(() => {
      ui.screen.value = 'crashed';
      ui.crashCause.value = 'structure';
    });
    const summary = screen.getByRole('region', { name: 'Structure limit' });
    expect(document.activeElement).toBe(summary);
    const retry = button(/retry/i);
    expect(retry.hasAttribute('autofocus')).toBe(false);
    retry.focus();
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(retry, { key, repeat: true })).toBe(false);
      fireEvent.keyUp(retry, { key });
    }
    expect(actions.restart).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(retry, { key: 'Enter', repeat: false })).toBe(true);
    fireEvent.click(retry);
    expect(actions.restart).toHaveBeenCalledOnce();
  });

  it('shows results and upgrades with no duplicate HUD, then routes retry and menu', () => {
    const { view, actions, ui } = setup('crashed', true);
    act(() => {
      ui.crashCause.value = 'structure';
    });
    expect(screen.getByText('Structure limit')).toBeTruthy();
    act(() => {
      view.distance.value = 345;
      view.earned.value = 690;
    });
    expect(screen.queryByRole('group', { name: 'Speed' })).toBeNull();
    expect(screen.getByText('345 m')).toBeTruthy();
    expect(screen.getByText('+$690')).toBeTruthy();
    expect(button(/upgrade income/i)).toBeTruthy();
    fireEvent.click(button(/retry/i));
    fireEvent.click(button(/main menu/i));
    expect(actions.restart).toHaveBeenCalled();
    expect(actions.toMenu).toHaveBeenCalled();
  });
});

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
