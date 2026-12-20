// @vitest-environment jsdom
import { emptyCourseView } from '../course-view.fixture';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { computed, signal } from '@preact/signals';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { TARGETS, type CourseTarget } from '@/config/target-course';
import { DEFAULT_CAREER, PRICES, type Career } from '@/config/career';
import type { HudView } from '@/ui/hud';
import type { DefencePhase } from '@/sim/base-defence';
import { AppShell } from './app-shell';
import type { CrashCause, ScreenId, SettingsView, UiActions, UiStateView } from './types';

afterEach(cleanup);

function setup(start: ScreenId, firstPlay = signal(false)) {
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
    targets: [] as CourseTarget[],
    mode: signal<'sandbox' | null>(null),
    sandboxUnlocked: signal(false),
    droneUnlocked: signal(false),
    drone: signal(false),
    droneCompleted: signal(0),
    payloadReleased: signal(false),
    canReleasePayload: signal(false),
    releasePayload: vi.fn(() => true),
    startSandbox: vi.fn(() => true),
    exitMode: vi.fn(() => true),
    outcome: signal<string | null>(null),
    conserve: signal(false),
    interception: signal(false),
    defence: signal<DefencePhase>('idle'),
    hit: signal<CourseTarget | null>(null),
    rewardAvailable: signal(false),
    requestReward: vi.fn(async () => true),
    testUpgrades,
    unlimitedFuel,
    practice: computed(() => testUpgrades.value || unlimitedFuel.value),
    runPractice: signal(false),
    setPracticeLevel: vi.fn(() => true),
    setPracticeVehicle: vi.fn(() => true),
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
    ringBonus: signal(0),
    rewardBonus: signal(0),
    persistent: signal(true),
    angle: signal(20),
    setAngle: vi.fn(),
    launch: vi.fn(),
    distanceDelta: signal<number | null>(null),
    previewUpgrade: vi.fn(),
    buyVehicle: vi.fn(),
    buy: vi.fn(() => true),
    resetProgress: vi.fn(() => true),
    undoReset: vi.fn(() => true),
    canUndoReset: signal(false),
  };
  const rootPress = vi.fn();
  const openDesert = vi.fn();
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
        onDesert={openDesert}
        firstPlay={firstPlay}
        presentation={presentation}
        ui={ui}
        actions={actions}
        hud={hud}
        settings={settings}
        career={view}
        controlsSlot={<div>Touch steering</div>}
      />
    </div>,
  );
  return { ui, actions, settings, hud, view, rootPress, replaying, openDesert };
}

describe('Distance Run', () => {
  it('offers both campaigns before the opening, with independent preview and Sandbox gates', () => {
    const { actions, view, openDesert } = setup('menu', signal(true));
    const drones = () => button(/Drone Campaign/) as HTMLButtonElement;
    expect(button(/Play.*Rockets/)).toBeTruthy();
    expect(drones().disabled).toBe(true);
    act(() => {
      view.droneUnlocked.value = true;
    });
    fireEvent.click(drones());
    expect(openDesert).toHaveBeenCalledOnce();
    expect(actions.play).not.toHaveBeenCalled();
    expect((button(/Sandbox/) as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps Drone Campaign locked until the Voss victory, independently of Sandbox', () => {
    const { view, openDesert } = setup('menu');
    const chapter = () => screen.getByRole('button', { name: /Drone Campaign/ }) as HTMLButtonElement;
    expect(chapter().disabled).toBe(true);
    act(() => {
      view.sandboxUnlocked.value = true;
      view.droneUnlocked.value = true;
    });
    act(() => {
      view.droneCompleted.value = 7;
    });
    expect(chapter().textContent).toContain('7 / 23');
    fireEvent.click(chapter());
    expect(openDesert).toHaveBeenCalledOnce();
    expect(view.startSandbox).not.toHaveBeenCalled();
  });
  const button = (name: RegExp) => screen.getByRole('button', { name });
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const workshop = () => fireEvent.click(button(/^Workshop$/));

  it('selects steering before Play and restores normal navigation after the opening', () => {
    const firstPlay = signal(true);
    const { actions, view, settings } = setup('menu', firstPlay);
    fireEvent.click(screen.getByRole('radio', { name: 'WASD' }));
    expect(settings.update).toHaveBeenCalledWith({ steering: 'wasd' });
    expect(actions.play).not.toHaveBeenCalled();
    expect((button(/Sandbox/) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button(/Play.*Rockets/));
    expect(actions.play).toHaveBeenCalledOnce();
    expect(view.openGarage).not.toHaveBeenCalled();
    act(() => {
      firstPlay.value = false;
    });
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(button(/^Distance Run$/)).toBeTruthy();
    expect(button(/^Settings$/)).toBeTruthy();
    act(() => {
      view.sandboxUnlocked.value = true;
    });
    fireEvent.click(button(/^Sandbox$/));
    expect(view.openGarage).toHaveBeenCalledBefore(view.startSandbox);
    expect(view.startSandbox).toHaveBeenCalledOnce();
  });

  it('keeps rocket requirements visible across workshop sections', () => {
    setup('garage');
    const progress = screen.getByRole('region', { name: 'Campaign progress' });
    expect(progress.textContent).toContain('0/6 tracks maxed');
    expect(progress.contains(button(/^Buy vehicle Tomahawk/))).toBe(true);
    const categories = screen.getByRole('navigation', { name: 'Upgrade categories' });
    for (const category of ['Flight', 'Impact', 'Income', 'Practice']) {
      const shortcut = screen.getByRole('button', { name: category });
      expect(categories.contains(shortcut)).toBe(true);
      fireEvent.click(shortcut);
      expect(document.activeElement?.id).toBe('category-' + category);
    }
    fireEvent.click(button(/^Targets/));
    expect(screen.getByRole('region', { name: 'Campaign progress' })).toBe(progress);
    expect(button(/^Buy vehicle Tomahawk/)).toBeTruthy();
  });

  it('keeps ground results free of site thumbnails before and after replay', () => {
    const { view, replaying } = setup('crashed');
    expect(screen.queryByRole('button', { name: 'Compare site' })).toBeNull();
    act(() => {
      view.targets.push({ ...TARGETS[1]!, x: 0, y: 0, z: 0, range: 250 });
      view.outcome.value = 'ground';
      view.distance.value = 126;
      view.career.value = { ...DEFAULT_CAREER, cash: 20 };
    });
    expect(screen.queryByRole('img', { name: 'Recommended' })).toBeNull();
    const purchases = screen.getAllByRole('button', { name: /^Upgrade / }) as HTMLButtonElement[];
    expect(purchases.filter((button) => !button.disabled).length).toBeGreaterThan(1);
    for (const button of purchases)
      expect(!!button.closest('.garage__upgrade--ready')).toBe(!button.disabled);
    expect(screen.getByText(/124 m short/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Compare site|Before|After/ })).toBeNull();
    expect(screen.getByRole('main', { name: 'Flight results' }).querySelector('canvas')).toBeNull();
    act(() => {
      replaying.value = true;
    });
    expect(screen.queryByRole('group', { name: 'Impact comparison' })).toBeNull();
    act(() => {
      replaying.value = false;
    });
    expect(screen.getByRole('main', { name: 'Flight results' }).querySelector('canvas')).toBeNull();
    expect(view.buy).not.toHaveBeenCalled();
  });

  it('keeps sandbox separate from the shop and labels practice flights', () => {
    const { view, ui, actions } = setup('garage');
    act(() => {
      view.mode.value = 'sandbox';
      view.runPractice.value = true;
    });
    expect(screen.queryByRole('button', { name: /Upgrade Fuel/ })).toBeNull();
    fireEvent.click(button(/^Play$/));
    expect(actions.play).toHaveBeenCalledOnce();
    act(() => {
      ui.screen.value = 'flight';
    });
    expect(screen.getByText('Sandbox')).toBeTruthy();
    act(() => {
      ui.screen.value = 'crashed';
      view.mode.value = 'sandbox';
    });
    expect(screen.getAllByText('122mm')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Sandbox rocket'), { target: { value: '1' } });
    expect(view.setPracticeVehicle).toHaveBeenCalledWith(1);
    fireEvent.click(button(/^Reset damage$/));
    expect(view.startSandbox).not.toHaveBeenCalled();
    fireEvent.click(button(/^Confirm reset$/));
    expect(view.startSandbox).toHaveBeenCalledOnce();
    fireEvent.click(button(/^Career$/));
    expect(view.exitMode).toHaveBeenCalledOnce();
  });

  it('distinguishes missed targets from campaign wins and advances through restart', () => {
    const { view, actions } = setup('crashed');
    expect(screen.getByText('Target missed')).toBeTruthy();
    act(() => {
      view.hit.value = { ...TARGETS[0]!, x: 0, y: 0, z: 0, range: 60 };
    });
    expect(screen.getByText('Mission clear')).toBeTruthy();
    fireEvent.click(button(/^Next launch$/));
    expect(actions.restart).toHaveBeenCalledOnce();
  });

  it('requires all available levels and cash to change vehicles', () => {
    const { view } = setup('crashed');
    const purchase = button(/^Buy vehicle Tomahawk/);
    expect(screen.getByText('Available on Khorramshahr')).toBeTruthy();
    expect(screen.queryByText('0/0')).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 100 };
    });
    expect(purchase.hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 99,
        levels: { fuel: 8, controls: 8, propulsion: 8, income: 8, warhead: 8, radius: 8, structure: 0 },
      };
    });
    expect(purchase.hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = { ...view.career.value, cash: 100 };
    });
    expect(screen.getByText('6/6 tracks maxed')).toBeTruthy();
    view.buyVehicle.mockReturnValue(true);
    fireEvent.click(purchase);
    expect(view.buyVehicle).toHaveBeenCalledOnce();
    expect(view.previewUpgrade).toHaveBeenCalledWith('vehicle');
  });
  it('offers another flight after defeating the final boss', () => {
    const { view, actions, openDesert } = setup('crashed');
    act(() => {
      view.hit.value = { ...TARGETS.at(-1)!, x: 0, y: 0, z: 0, range: 60000 };
    });
    expect(screen.getByRole('heading', { name: /Victory/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Drone Campaign/ })).toBeNull();
    act(() => {
      view.sandboxUnlocked.value = true;
    });
    fireEvent.click(button(/Drone Campaign/));
    expect(actions.toMenu).toHaveBeenCalledBefore(openDesert);
    act(() => {
      view.drone.value = true;
      view.career.value = { ...DEFAULT_CAREER, drone: true };
    });
    expect(screen.queryByRole('button', { name: /Drone Campaign/ })).toBeNull();
    fireEvent.click(button(/fly again/i));
    expect(actions.restart).toHaveBeenCalledOnce();
  });
  it('pulses once per ring without replaying the cue for normal income or practice', () => {
    const { view, hud } = setup('flight');
    const pulse = () => document.querySelector('.hud__ring');
    expect(pulse()).toBeNull();
    act(() => {
      hud.phase.value = 'cruise';
      view.earned.value = 30;
      view.ringBonus.value = 10;
    });
    const first = pulse();
    expect(first?.textContent).toBe('+$10');
    act(() => {
      view.earned.value = 32;
    });
    expect(pulse()).toBe(first);
    act(() => {
      view.ringBonus.value = 20;
    });
    expect(pulse()).not.toBe(first);
    expect(pulse()?.textContent).toBe('+$10');
    fireEvent.animationEnd(pulse()!);
    expect(pulse()).toBeNull();
    act(() => {
      view.ringBonus.value = 30;
    });
    expect(pulse()?.textContent).toBe('+$10');
    act(() => {
      view.ringBonus.value = 0;
    });
    expect(pulse()).toBeNull();
    act(() => {
      view.runPractice.value = true;
      view.ringBonus.value = 10;
    });
    expect(pulse()).toBeNull();
  });
  it('separates rings from distance pay and the optional multiplier', () => {
    const { view } = setup('crashed');
    act(() => {
      view.rewardAvailable.value = true;
      view.ringBonus.value = 20;
      view.earned.value = 20;
    });
    expect(screen.getByText('Rings +$20')).toBeTruthy();
    expect(screen.getByText('Distance $0')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '2.5× distance pay' })).toBeNull();
    act(() => {
      view.rewardAvailable.value = false;
      view.targetBonus.value = 50;
      view.rewardBonus.value = 15;
      view.earned.value = 95;
    });
    expect(screen.getByText('Distance $10')).toBeTruthy();
    expect(screen.getByText('Target +$50')).toBeTruthy();
    expect(screen.getByText('Video +$15')).toBeTruthy();
    act(() => {
      view.runPractice.value = true;
    });
    expect(screen.queryByText('Rings +$20')).toBeNull();
  });
  it('offers one optional reward only on paid results and uses the selected track', () => {
    const { view, ui } = setup('flight');
    act(() => {
      view.rewardAvailable.value = true;
      view.earned.value = 12;
    });
    expect(screen.queryByText(/watch an ad/i)).toBeNull();
    act(() => {
      ui.screen.value = 'crashed';
    });
    expect(button(/^2\.5× distance pay$/i)).toBeTruthy();
    fireEvent.click(button(/^Preview Radius$/));
    fireEvent.click(button(/\+1 per open track.*2× distance pay/i));
    expect(view.requestReward).toHaveBeenCalledWith('upgrade', 'radius');
    act(() => {
      view.runPractice.value = true;
    });
    expect(screen.queryByText(/watch an ad/i)).toBeNull();
  });
  it('guides launch and steering without manual power prompts', () => {
    const { settings, hud, view } = setup('flight');
    act(() => {
      settings.settings.value = {
        ...DEFAULT_SETTINGS,
        keyboard: { ...DEFAULT_SETTINGS.keyboard, yawLeft: 'KeyL' },
      };
    });
    expect(button(/^Launch/i).hasAttribute('disabled')).toBe(false);
    act(() => {
      hud.phase.value = 'boost';
    });
    expect(screen.getByText(/move mouse to steer/i)).toBeTruthy();
    act(() => {
      settings.settings.value = { ...settings.settings.value, mouseEnabled: false };
    });
    expect(screen.getByText(/move mouse to steer/i)).toBeTruthy();
    expect(screen.queryByText(/right .*thrust/i)).toBeNull();
    act(() => {
      settings.settings.value = { ...settings.settings.value, steering: 'wasd' };
    });
    expect(screen.getByText(/WASD to steer/i)).toBeTruthy();
    expect(document.querySelector('.hud__centre')).toBeNull();
    act(() => {
      hud.fuelFraction.value = 0.35;
    });
    expect(screen.queryByText(/save fuel/i)).toBeNull();
    act(() => {
      view.conserve.value = true;
    });
    expect(screen.queryByText(/save fuel/i)).toBeNull();
    act(() => {
      view.interception.value = true;
      hud.fuelFraction.value = 0;
    });
    expect(screen.getByRole('alert').textContent).toContain('Interceptor inbound!');
  });
  it.each([5, 20, 7, 44, 39, 28, 43])(
    'shows defence cues only for selected mission %i and distinguishes shield loss',
    (id) => {
      const { hud, settings, ui, view } = setup('flight');
      view.targets.push(
        ...[30, id].map((key) => ({ ...TARGETS.find((t) => t.id === key)!, x: 0, y: 0, z: 0, range: 8000 })),
      );
      act(() => {
        view.selected.value = 1;
      });
      expect(screen.getByText(/below 250 m or above 1,800 m/i)).toBeTruthy();
      act(() => {
        view.selected.value = 0;
      });
      expect(screen.queryByText(/below 250 m/i)).toBeNull();
      act(() => {
        view.selected.value = 1;
        hud.phase.value = 'cruise';
        settings.settings.value = { ...DEFAULT_SETTINGS, units: 'imperial' };
        view.defence.value = 'scan';
      });
      expect(screen.getByRole('alert').textContent).toMatch(/missile.*below 820 ft or above 5,906 ft/i);
      act(() => {
        view.defence.value = 'incoming';
        hud.fuelFraction.value = 0;
      });
      expect(screen.getByRole('alert').textContent).toMatch(/incoming.*steer hard.*hold/i);
      act(() => {
        ui.screen.value = 'paused';
      });
      expect(screen.queryByRole('alert')).toBeNull();
      act(() => {
        ui.screen.value = 'flight';
        view.defence.value = 'evaded';
      });
      expect(screen.getByText(/missile evaded/i).closest('[role=status]')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      act(() => {
        view.defence.value = 'clear';
      });
      expect(screen.getByText('Scan clear')).toBeTruthy();
      act(() => {
        view.interception.value = true;
      });
      expect(screen.getByRole('alert').textContent).toContain('Interceptor inbound!');
      act(() => {
        view.interception.value = false;
        view.defence.value = 'hit';
        view.outcome.value = 'defence';
        ui.screen.value = 'crashed';
      });
      expect(screen.getByRole('heading', { name: 'Base defence hit' })).toBeTruthy();
      expect(screen.getByText(/steer hard/i)).toBeTruthy();
      expect(screen.getByText(/below 820 ft or above 5,906 ft/i)).toBeTruthy();
      expect(screen.queryByText(/amber zone/i)).toBeNull();
    },
  );
  it('compares equipment without buying and updates a single preview through the final purchase', () => {
    const { view } = setup('garage');
    expect(screen.getByRole('heading', { name: 'Upgrade workshop' })).toBeTruthy();
    const fuel = button(/^Preview Fuel$/);
    expect(fuel.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(fuel);
    expect(fuel.getAttribute('aria-expanded')).toBe('true');
    const preview = (name: string) => screen.getByRole('region', { name: name + ' preview' });
    expect(preview('Fuel').textContent).toMatch(/4 s.*4.3 s/);
    fireEvent.click(fuel);
    expect(screen.queryByRole('region', { name: 'Fuel preview' })).toBeNull();
    fireEvent.click(button(/^Preview Propulsion$/));
    expect(preview('Propulsion').textContent).toMatch(/42 m\/s.*46 m\/s/);
    fireEvent.click(button(/^Preview Income$/));
    expect(preview('Income').textContent).toContain('$0.11/m');
    fireEvent.click(button(/^Preview Controls$/));
    expect(screen.queryByRole('region', { name: 'Income preview' })).toBeNull();
    expect(fuel.getAttribute('aria-expanded')).toBe('false');
    expect(preview('Controls').textContent).toMatch(/Basic steering.*Pitch control/);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 1 } };
    });
    expect(preview('Controls').textContent).toMatch(/Sharper steering/);
    act(() => {
      view.career.value = { ...view.career.value, vehicle: 4 };
    });
    fireEvent.click(button(/^Preview Structure$/));
    expect(preview('Structure').textContent).toMatch(/7 G.*Mach 1 shield/);
    expect(view.buy).not.toHaveBeenCalled();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 3000,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(preview('Structure').textContent).toMatch(/7 G.*9 G/);
    fireEvent.click(button(/^Upgrade Structure/));
    expect(view.buy).toHaveBeenCalledExactlyOnceWith('structure');
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 2 },
      };
    });
    expect(preview('Structure').textContent).toContain('9 G');
    expect(preview('Structure').textContent).not.toMatch(/next|level 3/i);
    fireEvent.click(toggle('Test upgrades & rockets'));
    expect(screen.queryByRole('region', { name: /preview/i })).toBeNull();
    fireEvent.click(toggle('Test upgrades & rockets'));
    expect(button(/^Preview Structure$/).getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the workshop immediately with the upgrade delta, replay and Retry', () => {
    const { view, actions } = setup('crashed');
    act(() => {
      view.distanceDelta.value = -8;
    });
    expect(screen.getByText(/−8 m since upgrade/)).toBeTruthy();
    expect(button(/^Retry$/)).toBeTruthy();
    fireEvent.click(button(/^Preview Warhead$/));
    expect(view.previewUpgrade).toHaveBeenCalledWith('warhead');
    expect(screen.getByRole('region', { name: 'Warhead preview' }).textContent).toContain('1.025× power');
    fireEvent.click(button(/^Preview Radius$/));
    expect(screen.getByRole('region', { name: 'Radius preview' }).textContent).toContain('1.5 m blast');
    expect(button(/^Buy vehicle/).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Watch replay' })).toBeNull();
    fireEvent.click(button(/^Targets/));
    workshop();
    expect(button(/^Retry$/)).toBeTruthy();
    act(() => {
      view.replayAvailable.value = true;
    });
    fireEvent.click(button(/^Watch replay$/));
    expect(view.startReplay).toHaveBeenCalledOnce();
    expect(actions.restart).not.toHaveBeenCalled();
  });

  it.each(['garage', 'crashed'] as const)('offers reversible practice options on %s', (start) => {
    const { view, actions } = setup(start);
    if (start === 'crashed') workshop();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 17, best: 90 };
    });
    const edit = toggle('Test upgrades & rockets');
    const fuel = toggle('Unlimited fuel');
    expect(edit.getAttribute('aria-checked')).toBe('false');
    expect(fuel.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('6 ready')).toBeTruthy();
    fireEvent.click(fuel);
    expect(fuel.getAttribute('aria-checked')).toBe('true');
    expect(edit.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Unlimited')).toBeTruthy();
    expect(screen.getByText('90 m')).toBeTruthy();
    expect(screen.getByText('$17')).toBeTruthy();
    expect(screen.queryByText('6 ready')).toBeNull();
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
    expect(screen.getByText('6 ready')).toBeTruthy();
    expect(button(/upgrade fuel/i).hasAttribute('disabled')).toBe(false);
    if (start === 'garage') expect(button(/undo reset/i)).toBeTruthy();
    fireEvent.click(button(/main menu/i));
    expect(actions.toMenu).toHaveBeenCalledOnce();
  });

  it('shows the effective practice equipment without claiming ownership or income', () => {
    const { view } = setup('garage');
    fireEvent.click(toggle('Test upgrades & rockets'));
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { warhead: 40, radius: 40, fuel: 40, propulsion: 40, controls: 40, structure: 2, income: 40 },
      };
    });
    expect(screen.queryByText('All upgrades owned')).toBeNull();
    expect(screen.getAllByLabelText('Level 40 of 40')).toHaveLength(6);
    expect(screen.getByLabelText('Level 2 of 2')).toBeTruthy();
    expect(screen.getByText('10 s')).toBeTruthy();
    expect(screen.getByText('Glide control')).toBeTruthy();
    expect(screen.getByText('Mach 1 shield · 9 G')).toBeTruthy();
    expect(screen.getByText('$0.50/m')).toBeTruthy();
    fireEvent.click(toggle('Unlimited fuel'));
    expect(screen.getByText('10 s · Unlimited')).toBeTruthy();
  });

  it.each([
    ['metric', '50 m/s', '11 m', '8 m'],
    ['imperial', '112 mph', '36 ft', '26 ft'],
  ] as const)(
    'reports only text peaks in %s alongside the single paid distance',
    (units, speed, altitude, distance) => {
      const { view, settings } = setup('crashed');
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
    const { view } = setup('crashed');
    act(() => {
      view.distance.value = 175;
      view.earned.value = 17;
    });
    const result = screen.getByRole('region', { name: 'Flight complete' });
    workshop();
    fireEvent.click(toggle('Test upgrades & rockets'));
    expect(result.textContent).toContain('+$17');
    act(() => {
      view.runPractice.value = true;
      view.earned.value = 0;
    });
    fireEvent.click(toggle('Test upgrades & rockets'));
    expect(result.textContent).toContain('175 m');
    expect(result.textContent).toContain('Practice');
    expect(result.textContent).toContain('No payout');
    expect(result.textContent).not.toContain('$');
  });

  it('offers a cash goal, ready purchases and completion as progress changes', () => {
    const { view } = setup('garage');
    expect(screen.getByText(/Fuel · \$10 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 3 };
    });
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(3);
    expect(screen.getByText(/Fuel · \$7 to go/)).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, cash: 17 };
    });
    expect(screen.getByText('6 ready')).toBeTruthy();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { warhead: 40, radius: 40, fuel: 40, propulsion: 40, controls: 40, structure: 2, income: 40 },
      };
    });
    expect(screen.getByText('All upgrades owned')).toBeTruthy();
  });

  it('requires confirmation in the garage and offers undo in both workshop views', () => {
    const { view, ui } = setup('garage');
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
    expect(button(/undo reset/i)).toBeTruthy();
  });
  it('enters the garage from the main menu', () => {
    const { view, actions } = setup('menu');
    expect(screen.getByRole('heading', { name: 'Tactical Missile Launcher' })).toBeTruthy();
    fireEvent.click(button(/distance run/i));
    expect(view.openGarage).toHaveBeenCalledOnce();
    expect(actions.play).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /play/i })).toBeNull();
  });
  it('shares live purchase limits, cash, records and navigation in the garage', () => {
    const { view, actions } = setup('garage');
    expect(screen.getByRole('heading', { name: /Distance run/i })).toBeTruthy();
    expect(screen.getByText(/pitch.*authority/i)).toBeTruthy();
    expect(screen.getAllByLabelText('Level 0 of 8')).toHaveLength(6);
    expect(screen.getByText('$0.10/m')).toBeTruthy();
    expect(screen.getByText('$0.10 → $0.11/m')).toBeTruthy();
    expect(screen.getByText('4 → 4.3 s')).toBeTruthy();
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
      view.career.value = { ...DEFAULT_CAREER, vehicle: 4, levels: { ...DEFAULT_CAREER.levels, fuel: 40 } };
    });
    for (const [controls, reward] of [
      [1, /steering.*14/i],
      [13, /yaw.*roll/i],
      [27, /glide.*control/i],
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
    const { view } = setup(screenId);
    if (screenId === 'crashed') workshop();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, vehicle: 4 };
    });
    expect(screen.getByText('Mach 1 shield')).toBeTruthy();
    expect(screen.getByLabelText('Level 0 of 2')).toBeTruthy();
    const purchase = () => button(/^Upgrade Structure \$600$/);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, vehicle: 4, cash: 599 };
    });
    expect(purchase().hasAttribute('disabled')).toBe(true);
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, vehicle: 4, cash: 600 };
    });
    fireEvent.click(purchase());
    expect(view.buy).toHaveBeenCalledWith('structure');
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        cash: 3000,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(screen.getByLabelText('Level 1 of 2')).toBeTruthy();
    expect(screen.getByText('7 G → 9 G')).toBeTruthy();
    fireEvent.click(button(/^Upgrade Structure \$3,000$/));
    expect(view.buy).toHaveBeenCalledTimes(2);
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 2 },
      };
    });
    expect(screen.getByLabelText('Level 2 of 2')).toBeTruthy();
    expect(screen.getByText('Mach 1 shield · 9 G')).toBeTruthy();
    const max = button(/^Upgrade Structure Max$/);
    expect(max.hasAttribute('disabled')).toBe(true);
    fireEvent.click(max);
    expect(view.buy).toHaveBeenCalledTimes(2);
  });

  it('warns before a Propulsion purchase can unlock Mach 1 without a shield', () => {
    const { view } = setup('garage');
    const select = (propulsion: number, structure = 0) => {
      act(() => {
        view.career.value = {
          ...DEFAULT_CAREER,
          vehicle: 4,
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
    const { ui, view } = setup('flight');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, vehicle: 4, cash: 800 };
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
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
    });
    expect(summary.textContent).toContain('Mach 1 shockwave');
    expect(screen.queryByText('Thrust reduced')).toBeNull();
  });

  it.each([
    [0, 'Climb angle', 'Lift off vertically, then tip forward'],
    [1, 'Launch angle', 'Set the rail angle, then launch'],
    [2, 'Climb angle', 'Take off from the runway, then climb'],
    [5, 'Climb angle', 'Take off from the runway, then climb'],
  ] as const)('describes takeoff for drone %i on the shared pad', (vehicle, name, hint) => {
    const { view } = setup('flight');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, drone: true, vehicle };
    });
    expect(screen.getByText(hint)).toBeTruthy();
    fireEvent.input(screen.getByRole('slider', { name }), { target: { value: '35' } });
    expect(view.setAngle).toHaveBeenCalledWith(35);
    view.targets.push(
      ...[30, 5].map((id) => ({ ...TARGETS.find((t) => t.id === id)!, x: 0, y: 0, z: 0, range: 8000 })),
    );
    act(() => {
      view.selected.value = 1;
    });
    expect(screen.getByText(/Defence · Below/)).toBeTruthy();
    expect(screen.queryByText(hint)).toBeNull();
  });
  it('limits the release hint to the airborne MQ-9 with a payload', () => {
    const { hud, view } = setup('flight');
    const hint = () => screen.queryByText('Left click to release');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, drone: true, vehicle: 2 };
    });
    expect(hint()).toBeNull();
    act(() => {
      hud.phase.value = 'cruise';
    });
    expect(hint()).toBeNull();
    act(() => {
      view.canReleasePayload.value = true;
    });
    expect(hint()).toBeTruthy();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, vehicle: 2 };
    });
    expect(hint()).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, drone: true, vehicle: 1 };
    });
    expect(hint()).toBeNull();
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, drone: true, vehicle: 2 };
      view.payloadReleased.value = true;
    });
    expect(hint()).toBeNull();
  });
  it('keeps touch release separate from steering even during defence', ({ onTestFinished }) => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { hud, view, rootPress } = setup('flight');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, drone: true, vehicle: 2 };
      hud.phase.value = 'cruise';
      view.defence.value = 'scan';
    });
    expect(screen.queryByRole('button', { name: 'Release' })).toBeNull();
    act(() => {
      view.canReleasePayload.value = true;
    });
    const release = button(/^Release$/);
    fireEvent.pointerDown(release);
    fireEvent.click(release);
    expect(rootPress).not.toHaveBeenCalled();
    expect(view.releasePayload).toHaveBeenCalledOnce();
    act(() => {
      view.payloadReleased.value = true;
    });
    expect(screen.queryByRole('button', { name: 'Release' })).toBeNull();
  });
  it('shows live pad and flight values and keeps the launch panel separate from touch zones', () => {
    const { view, hud, ui, rootPress } = setup('flight');
    const angle = screen.getByRole('slider', { name: 'Launch angle' }) as HTMLInputElement;
    expect([angle.min, angle.max, angle.step, angle.value]).toEqual(['0', '85', '1', '20']);
    expect(screen.getByText('Touch steering')).toBeTruthy();
    fireEvent.pointerDown(button(/pause/i));
    fireEvent.pointerDown(angle);
    expect(rootPress).not.toHaveBeenCalled();
    fireEvent.input(angle, { target: { value: '35' } });
    expect(view.setAngle).toHaveBeenCalledWith(35);
    expect(button(/launch/i).hasAttribute('disabled')).toBe(false);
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

  it('keeps the near-Mach warning without speed-hold prompts', () => {
    const { hud, view } = setup('flight');
    act(() => {
      hud.phase.value = 'cruise';
      hud.throttle.value = 0.49;
      hud.fuelFraction.value = 0.4;
      hud.speedMps.value = 339.8;
    });
    expect(screen.getByText('Mach 0.99')).toBeTruthy();
    expect(screen.getByText('NO SHIELD')).toBeTruthy();
    expect(screen.queryByText(/SPEED HOLD|50% holds speed/)).toBeNull();
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 1 },
      };
      hud.fuelFraction.value = 0;
    });
    expect(screen.queryByText('NO SHIELD')).toBeNull();
    expect(screen.queryByText('SPEED HOLD')).toBeNull();
    act(() => {
      hud.speedMps.value = 340;
    });
    expect(screen.getByText('Mach 1.00')).toBeTruthy();
  });

  it.each(['damaged', 'boost', 'crashed'] as const)('omits throttle and speed hold in %s', (phase) => {
    const { hud } = setup('flight');
    act(() => {
      hud.phase.value = phase;
      hud.throttle.value = 0.5;
      hud.speedMps.value = 200;
    });
    expect(screen.queryByText(/SPEED HOLD|50% holds speed/)).toBeNull();
    expect(screen.queryByRole('meter', { name: 'Throttle' })).toBeNull();
  });

  it('warns only above the visible Structure limit and stays clear at maximum', () => {
    const { hud, view } = setup('flight');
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
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        levels: { ...DEFAULT_CAREER.levels, structure: 2 },
      };
      hud.gLoad.value = 9;
    });
    expect(reading()).toContain('9.0');
    expect(reading()).toContain('/ 9 G');
    expect(screen.queryByText('OVER LIMIT')).toBeNull();
  });

  it.each([
    [0, 'Thrust reduced'],
    [1, 'Steering damaged'],
    [14, 'Steering damaged'],
    [27, 'Steering damaged'],
    [28, 'Glide damaged'],
    [40, 'Glide damaged'],
  ] as const)('names the lost part at Controls level %i in flight and on results', (controls, loss) => {
    const { view, ui, hud } = setup('flight');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls } };
      hud.phase.value = 'damaged';
      hud.throttle.value = 0.75;
    });
    expect(screen.getByText(loss.toUpperCase())).toBeTruthy();
    expect(screen.getByText('Touch steering')).toBeTruthy();
    expect(screen.queryByRole('meter', { name: 'Throttle' })).toBeNull();
    act(() => {
      ui.crashCause.value = 'structure';
      ui.screen.value = 'crashed';
    });
    expect(screen.getByText(loss)).toBeTruthy();
  });

  it('preserves the finished loss when purchasing the next level and clears it on retry', () => {
    const { view, ui, replaying } = setup('flight');
    act(() => {
      view.career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        cash: PRICES.controls[27]!,
        levels: { ...DEFAULT_CAREER.levels, controls: 27 },
      };
      ui.crashCause.value = 'structure';
      ui.screen.value = 'crashed';
    });
    expect(screen.getByText('Steering damaged')).toBeTruthy();
    workshop();
    fireEvent.click(button(/upgrade controls/i));
    expect(view.buy).toHaveBeenCalledWith('controls');
    act(() => {
      view.career.value = { ...DEFAULT_CAREER, levels: { ...DEFAULT_CAREER.levels, controls: 28 } };
      replaying.value = true;
    });
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    fireEvent.click(button(/^Results$/));
    expect(button(/^Workshop$/).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Steering damaged')).toBeTruthy();
    expect(screen.queryByText('Glide damaged')).toBeNull();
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
    const { hud } = setup('flight');
    act(() => {
      hud.fuelFraction.value = 0;
      hud.phase.value = 'damaged';
    });
    expect(screen.getByText('THRUST REDUCED')).toBeTruthy();
    expect(screen.queryByText('FUEL CRITICAL')).toBeNull();
    act(() => {
      hud.phase.value = 'crashed';
    });
    expect(screen.getByText('IMPACT')).toBeTruthy();
    expect(screen.queryByText('FUEL CRITICAL')).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('keeps distance units consistent from the HUD through results and purchases', () => {
    const { view, settings, ui, hud } = setup('flight');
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
    const { actions, ui } = setup('flight');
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
    const { view, actions, ui } = setup('crashed');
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
  it('offers a replay without restarting or leaving the result', () => {
    const { view, actions, replaying } = setup('crashed');
    act(() => {
      view.replayAvailable.value = true;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Watch replay' }));
    expect(view.startReplay).toHaveBeenCalledOnce();
    act(() => {
      replaying.value = true;
    });
    expect(screen.queryByRole('region', { name: 'Flight complete' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Results' }));
    expect(screen.getByRole('region', { name: 'Flight complete' })).toBeTruthy();
    expect(actions.restart).not.toHaveBeenCalled();
  });

  it('explains automatic full power on pause', () => {
    setup('paused');
    const table = screen.getByRole('table', { name: /controls/i });
    expect(table.textContent).toMatch(/automatic full power/i);
    expect(table.textContent).not.toMatch(/keyboard|gamepad|Space/);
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
    expect(screen.getByRole('region', { name: 'Flight complete' })).toBeTruthy();
  });

  it('settings screen writes through settings.update and closes', () => {
    const { settings, actions } = setup('settings');
    fireEvent.click(screen.getByRole('switch', { name: /invert y/i }));
    expect(settings.update).toHaveBeenCalledWith({ invertY: true });
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(actions.closeSettings).toHaveBeenCalled();
  });
});
