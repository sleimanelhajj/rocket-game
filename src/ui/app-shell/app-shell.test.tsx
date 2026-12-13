// @vitest-environment jsdom
import { emptyCourseView } from '../course-view.fixture';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { computed, signal } from '@preact/signals';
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
  const testUpgrades = signal(false);
  const unlimitedFuel = signal(false);
  const view = {
    ...emptyCourseView(),
    active: signal(start !== 'menu'),
    testUpgrades,
    unlimitedFuel,
    practice: computed(() => testUpgrades.value || unlimitedFuel.value),
    runPractice: signal(false),
    setPracticeLevel: vi.fn(() => true),
    setTestUpgrades(enabled: boolean) {
      testUpgrades.value = enabled;
      return true;
    },
    setUnlimitedFuel(enabled: boolean) {
      unlimitedFuel.value = enabled;
      return true;
    },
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
  const replaying = signal(false);
  const presentation = {
    replaying,
    options: signal({
      camera: 'chase',
      time: 'auto',
      weather: 'auto',
      ambient: false,
      cockpit: false,
    } as const),
    replayAvailable: view.replayAvailable,
    paused: signal(false),
    cursor: signal(0),
    duration: signal(4),
    replayCamera: signal('orbit' as const),
    changeAngle: vi.fn(),
    update: vi.fn(),
    seek: vi.fn(),
    startReplay: view.startReplay,
    stopReplay: () => {
      replaying.value = false;
    },
    togglePause: vi.fn(),
  };
  render(
    <div onPointerDown={rootPress}>
      <AppShell
        presentation={presentation}
        ui={ui}
        actions={actions}
        hud={hud}
        settings={settings}
        career={withCareer ? view : undefined}
        controlsSlot={<div>Touch throttle</div>}
      />
    </div>,
  );
  return { ui, actions, settings, hud, view, rootPress, replaying };
}

describe('Distance Run', () => {
  const button = (name: RegExp) => screen.getByRole('button', { name });
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const workshop = () => fireEvent.click(button(/^Workshop$/));

  it('compares equipment without buying and updates a single preview through the final purchase', () => {
    const { view } = setup('garage', true);
    expect(screen.getByRole('heading', { name: 'Upgrade workshop' })).toBeTruthy();
    const fuel = button(/^Preview Fuel$/);
    expect(fuel.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(fuel);
    expect(fuel.getAttribute('aria-expanded')).toBe('true');
    const preview = (name: string) => screen.getByRole('region', { name: name + ' preview' });
    expect(preview('Fuel').textContent).toMatch(/4 s.*4.8 s/);
    fireEvent.click(fuel);
    expect(screen.queryByRole('region', { name: 'Fuel preview' })).toBeNull();
    fireEvent.click(button(/^Preview Propulsion$/));
    expect(preview('Propulsion').textContent).toMatch(/42 m\/s.*45 m\/s/);
    fireEvent.click(button(/^Preview Income$/));
    expect(preview('Income').textContent).toContain('$0.11/m');
    fireEvent.click(button(/^Preview Controls$/));
    expect(screen.queryByRole('region', { name: 'Income preview' })).toBeNull();
    expect(fuel.getAttribute('aria-expanded')).toBe('false');
    expect(preview('Controls').textContent).toMatch(/Basic steering.*Horizontal fins/);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 1 } };
    });
    expect(preview('Controls').textContent).toMatch(/Sharper steering/);
    fireEvent.click(button(/^Preview Structure$/));
    expect(preview('Structure').textContent).toMatch(/7 G.*Mach 1 shield/);
    expect(view.buy).not.toHaveBeenCalled();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 25000,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(preview('Structure').textContent).toMatch(/7 G.*9 G/);
    fireEvent.click(button(/^Upgrade Structure/));
    expect(view.buy).toHaveBeenCalledExactlyOnceWith('structure');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, structure: 2 } };
    });
    expect(preview('Structure').textContent).toContain('9 G');
    expect(preview('Structure').textContent).not.toMatch(/next|level 3/i);
    fireEvent.click(toggle('Test upgrades'));
    expect(screen.queryByRole('region', { name: /preview/i })).toBeNull();
    fireEvent.click(toggle('Test upgrades'));
    expect(button(/^Preview Structure$/).getAttribute('aria-expanded')).toBe('false');
  });

  it('starts with a compact result and keeps Retry available across workshop and replay choices', () => {
    const { view, actions } = setup('crashed', true);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Watch replay' })).toBeNull();
    expect(button(/^Workshop$/).getAttribute('aria-expanded')).toBe('false');
    expect(button(/^Retry$/)).toBeTruthy();
    workshop();
    expect(button(/^Workshop$/).getAttribute('aria-expanded')).toBe('true');
    expect(button(/^Retry$/)).toBeTruthy();
    fireEvent.click(button(/^Daily/));
    workshop();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(button(/^Retry$/)).toBeTruthy();
    act(() => {
      view.replayAvailable.value = true;
    });
    fireEvent.click(button(/^Watch replay$/));
    expect(view.startReplay).toHaveBeenCalledOnce();
    expect(actions.restart).not.toHaveBeenCalled();
  });

  it.each(['garage', 'crashed'] as const)('offers reversible practice options on %s', (start) => {
    const { view, actions } = setup(start, true);
    if (start === 'crashed') workshop();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 17, best: 90 };
    });
    const edit = toggle('Test upgrades');
    const fuel = toggle('Unlimited fuel');
    expect(edit.getAttribute('aria-checked')).toBe('false');
    expect(fuel.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('2 ready')).toBeTruthy();
    fireEvent.click(fuel);
    expect(fuel.getAttribute('aria-checked')).toBe('true');
    expect(edit.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Unlimited')).toBeTruthy();
    expect(screen.getByText('90 m')).toBeTruthy();
    expect(screen.getByText('$17')).toBeTruthy();
    expect(screen.queryByText('2 ready')).toBeNull();
    expect(screen.queryByText(/\/m$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^upgrade/i })).toBeNull();

    fireEvent.click(edit);
    expect(edit.getAttribute('aria-checked')).toBe('true');
    expect(fuel.getAttribute('aria-checked')).toBe('true');
    act(() => {
      view.canUndoReset.value = true;
    });
    fireEvent.click(fuel);
    expect(view.testUpgrades.value).toBe(true);
    expect(view.unlimitedFuel.value).toBe(false);
    expect(screen.queryByText('Unlimited')).toBeNull();
    expect(screen.queryByRole('button', { name: /reset|^upgrade/i })).toBeNull();
    fireEvent.click(button(start === 'garage' ? /^play$/i : /retry/i));
    expect(start === 'garage' ? actions.play : actions.restart).toHaveBeenCalledOnce();

    fireEvent.click(edit);
    expect(screen.getByText('2 ready')).toBeTruthy();
    expect(button(/upgrade fuel/i).hasAttribute('disabled')).toBe(false);
    if (start === 'garage') expect(button(/undo reset/i)).toBeTruthy();
    fireEvent.click(button(/main menu/i));
    expect(actions.toMenu).toHaveBeenCalledOnce();
  });

  it('shows the effective practice equipment without claiming ownership or income', () => {
    const { view } = setup('garage', true);
    fireEvent.click(toggle('Test upgrades'));
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        levels: { fuel: 40, propulsion: 40, controls: 40, structure: 2, income: 40 },
      };
    });
    expect(screen.queryByText('All upgrades owned')).toBeNull();
    expect(screen.getAllByLabelText('Level 40 of 40')).toHaveLength(4);
    expect(screen.getByLabelText('Level 2 of 2')).toBeTruthy();
    expect(screen.getByText('36 s')).toBeTruthy();
    expect(screen.getByText('Wing and four fins')).toBeTruthy();
    expect(screen.getByText('Mach 1 shield · 9 G')).toBeTruthy();
    expect(screen.getByText('$0.50/m')).toBeTruthy();
    fireEvent.click(toggle('Unlimited fuel'));
    expect(screen.getByText('36 s · Unlimited')).toBeTruthy();
  });

  it.each([
    ['metric', '50 m/s', '11 m', '8 m'],
    ['imperial', '112 mph', '36 ft', '26 ft'],
  ] as const)(
    'reports only text peaks in %s alongside the single paid distance',
    (units, speed, altitude, distance) => {
      const { view, settings } = setup('crashed', true);
      act(() => {
        settings.settings.value = { ...DEFAULT_SETTINGS, units };
        view.report.value = { peakSpeedMps: 50, peakAltitudeM: 11, peakDistanceM: 8.85 };
        view.distance.value = 8;
      });
      const result = screen.getByRole('region', { name: 'Flight complete' });
      expect(result.textContent).toContain(speed);
      expect(result.textContent).toContain(altitude);
      expect(result.textContent).toContain(distance);
      expect(screen.getAllByText(distance)).toHaveLength(1);
      expect(screen.queryByText('Flight history')).toBeNull();
      expect(screen.queryByRole('figure')).toBeNull();
      expect(screen.queryByRole('slider', { name: 'Flight time' })).toBeNull();
      expect(result.textContent).not.toMatch(/Fuel|Launch|Finish|%/);
    },
  );

  it('keeps the completed result separate from the next practice selection', () => {
    const { view } = setup('crashed', true);
    act(() => {
      view.distance.value = 175;
      view.earned.value = 17;
    });
    const result = screen.getByRole('region', { name: 'Flight complete' });
    workshop();
    fireEvent.click(toggle('Test upgrades'));
    expect(result.textContent).toContain('+$17');
    act(() => {
      view.runPractice.value = true;
      view.earned.value = 0;
    });
    fireEvent.click(toggle('Test upgrades'));
    expect(result.textContent).toContain('175 m');
    expect(result.textContent).toContain('Practice');
    expect(result.textContent).toContain('No payout');
    expect(result.textContent).not.toContain('$');
  });

  it('offers a cash goal, ready purchases and completion as progress changes', () => {
    const { view } = setup('garage', true);
    expect(screen.getByText(/Fuel · \$10 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 7 };
    });
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(7);
    expect(screen.getByText(/Fuel · \$3 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 17 };
    });
    expect(screen.getByText('2 ready')).toBeTruthy();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        levels: { fuel: 40, propulsion: 40, controls: 40, structure: 2, income: 40 },
      };
    });
    expect(screen.getByText('All upgrades owned')).toBeTruthy();
  });

  it('requires confirmation in the garage, offers undo and keeps reset out of results', () => {
    const { view, ui } = setup('garage', true);
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 180, best: 72 };
      view.canReset.value = true;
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
      view.canReset.value = false;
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
    expect(screen.getAllByLabelText('Level 0 of 40')).toHaveLength(4);
    expect(screen.getByText('$0.10/m')).toBeTruthy();
    expect(screen.getByText('$0.10 → $0.11/m')).toBeTruthy();
    expect(screen.getByText('4 → 4.8 s')).toBeTruthy();
    expect(screen.getByText(/42 → \d+ m\/s/)).toBeTruthy();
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
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, fuel: 40 } };
    });
    for (const [controls, reward] of [
      [1, /steering.*14/i],
      [13, /vertical fins.*yaw/i],
      [27, /wing.*glide/i],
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

  it.each(['garage', 'crashed'] as const)('shows the ordered Structure purchases in %s', (screenId) => {
    const { view } = setup(screenId, true);
    if (screenId === 'crashed') workshop();
    expect(screen.getByText('Mach 1 shield')).toBeTruthy();
    expect(screen.getByLabelText('Level 0 of 2')).toBeTruthy();
    const purchase = () => button(/^Upgrade Structure \$600$/);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 599 };
    });
    expect(purchase().hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 600 };
    });
    fireEvent.click(purchase());
    expect(view.buy).toHaveBeenCalledWith('structure');
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 25000,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(screen.getByLabelText('Level 1 of 2')).toBeTruthy();
    expect(screen.getByText('7 G → 9 G')).toBeTruthy();
    fireEvent.click(button(/^Upgrade Structure \$25,000$/));
    expect(view.buy).toHaveBeenCalledTimes(2);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, structure: 2 } };
    });
    expect(screen.getByLabelText('Level 2 of 2')).toBeTruthy();
    expect(screen.getByText('Mach 1 shield · 9 G')).toBeTruthy();
    const max = button(/^Upgrade Structure Max$/);
    expect(max.hasAttribute('disabled')).toBe(true);
    fireEvent.click(max);
    expect(view.buy).toHaveBeenCalledTimes(2);
  });

  it('warns before a Propulsion purchase can unlock Mach 1 without a shield', () => {
    const { view } = setup('garage', true);
    const select = (propulsion: number, structure = 0) => {
      act(() => {
        view.career.value = {
          ...DEFAULT_CAREER,
          levels: { ...DEFAULT_CAREER.levels, propulsion, structure },
        };
      });
    };
    select(25);
    expect(screen.queryByText('Mach 1 shield required')).toBeNull();
    for (const level of [26, 27, 40]) {
      select(level);
      expect(screen.getByText('Mach 1 shield required')).toBeTruthy();
    }
    select(40, 1);
    expect(screen.queryByText('Mach 1 shield required')).toBeNull();
  });

  it('explains a shockwave loss and keeps the result after buying a shield', () => {
    const { ui, view } = setup('flight', true);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 800 };
      ui.crashCause.value = 'shockwave';
      ui.screen.value = 'crashed';
    });
    const summary = screen.getByRole('region', { name: 'Mach 1 shockwave' });
    expect(summary.textContent).toContain('Structure');
    expect(summary.textContent).toContain('shield');
    workshop();
    fireEvent.click(button(/^Upgrade Structure \$600$/));
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 200,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(summary.textContent).toContain('Mach 1 shockwave');
    expect(screen.queryByText('Tip lost')).toBeNull();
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

  it('keeps the near-Mach warning and speed hold consistent with the live build', () => {
    const { hud, view } = setup('flight', true);
    act(() => {
      hud.phase.value = 'cruise';
      hud.throttle.value = 0.49;
      hud.fuelFraction.value = 0.4;
      hud.speedMps.value = 339.8;
    });
    expect(screen.getByText('Mach 0.99')).toBeTruthy();
    expect(screen.getByText('NO SHIELD')).toBeTruthy();
    expect(screen.getByText('SPEED HOLD')).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, structure: 1 } };
      hud.fuelFraction.value = 0;
    });
    expect(screen.queryByText('NO SHIELD')).toBeNull();
    expect(screen.queryByText('SPEED HOLD')).toBeNull();
    act(() => {
      hud.speedMps.value = 340;
    });
    expect(screen.getByText('Mach 1.00')).toBeTruthy();
  });

  it('hides unavailable speed hold on tip loss, depletion and impact while keeping it after fin loss', () => {
    const { hud, view } = setup('flight', true);
    act(() => {
      hud.phase.value = 'damaged';
      hud.throttle.value = 0.5;
      hud.fuelFraction.value = 0.4;
      hud.speedMps.value = 200;
    });
    const hint = () => screen.queryByText(/SPEED HOLD|50% holds speed/);
    expect(hint()).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 1 } };
    });
    expect(screen.getByText('SPEED HOLD')).toBeTruthy();
    act(() => {
      hud.fuelFraction.value = 0;
    });
    expect(hint()).toBeNull();
    act(() => {
      hud.fuelFraction.value = 0.5;
      hud.phase.value = 'crashed';
    });
    expect(hint()).toBeNull();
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
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, structure: 2 } };
      hud.gLoad.value = 9;
    });
    expect(reading()).toContain('9.0');
    expect(reading()).toContain('/ 9 G');
    expect(screen.queryByText('OVER LIMIT')).toBeNull();
  });

  it.each([
    [0, 'Tip lost'],
    [1, 'Fin lost'],
    [14, 'Fin lost'],
    [27, 'Fin lost'],
    [28, 'Wing lost'],
    [40, 'Wing lost'],
  ] as const)('names the lost part at Controls level %i in flight and on results', (controls, loss) => {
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
  });

  it('preserves the finished loss when purchasing the next level and clears it on retry', () => {
    const { view, ui, replaying } = setup('flight', true);
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 8000,
        levels: { ...DEFAULT_CAREER.levels, controls: 27 },
      };
      ui.crashCause.value = 'structure';
      ui.screen.value = 'crashed';
    });
    expect(screen.getByText('Fin lost')).toBeTruthy();
    workshop();
    fireEvent.click(button(/upgrade controls/i));
    expect(view.buy).toHaveBeenCalledWith('controls');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 28 } };
      replaying.value = true;
    });
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    fireEvent.click(button(/^Results$/));
    expect(button(/^Workshop$/).getAttribute('aria-expanded')).toBe('true');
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
    workshop();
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
    workshop();
    expect(button(/upgrade income/i)).toBeTruthy();
    fireEvent.click(button(/retry/i));
    fireEvent.click(button(/main menu/i));
    expect(actions.restart).toHaveBeenCalled();
    expect(actions.toMenu).toHaveBeenCalled();
  });
});

describe('AppShell', () => {
  it('offers an optional sandbox replay without restarting or leaving the result', () => {
    const { view, actions, replaying } = setup('crashed');
    act(() => {
      view.replayAvailable.value = true;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(view.startReplay).toHaveBeenCalledOnce();
    act(() => {
      replaying.value = true;
    });
    expect(screen.queryByRole('region', { name: 'Flight ended' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Results' }));
    expect(screen.getByRole('region', { name: 'Flight ended' })).toBeTruthy();
    expect(actions.restart).not.toHaveBeenCalled();
  });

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
