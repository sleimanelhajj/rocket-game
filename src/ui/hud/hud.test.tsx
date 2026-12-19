// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_CAREER } from '@/config/career';
import { DEFAULT_SETTINGS, type UnitSystem } from '@/config/settings-defaults';
import type { CareerView } from '@/ui/app-shell/types';
import { emptyCourseView } from '../course-view.fixture';
import { Hud } from './hud';
import type { HudView } from './types';

afterEach(cleanup);

function makeHud() {
  return {
    speedMps: signal(100),
    altitudeM: signal(1000),
    fuelFraction: signal(0.5),
    throttle: signal(0.75),
    gLoad: signal(2),
    phase: signal('cruise'),
    fps: signal(60),
  } satisfies HudView;
}

const readout = (name: string) => screen.getByRole('group', { name }).textContent ?? '';

function makeCareer(testUpgrades = false, unlimitedFuel = false) {
  return {
    ...emptyCourseView(),
    openGarage: vi.fn(),
    career: signal(DEFAULT_CAREER),
    distance: signal(0),
    earned: signal(0),
    persistent: signal(true),
    canUndoReset: signal(false),
    resetProgress: vi.fn(),
    undoReset: vi.fn(),
    angle: signal(20),
    setAngle: vi.fn(),
    launch: vi.fn(),
    buy: vi.fn(),
    testUpgrades: signal(testUpgrades),
    unlimitedFuel: signal(unlimitedFuel),
    practice: signal(testUpgrades || unlimitedFuel),
    runPractice: signal(testUpgrades || unlimitedFuel),
    setTestUpgrades: vi.fn(),
    setPracticeVehicle: vi.fn(),
    setPracticeLevel: vi.fn(),
    setUnlimitedFuel: vi.fn(),
  } satisfies CareerView;
}

function showPractice(testUpgrades: boolean, unlimitedFuel: boolean) {
  const hud = makeHud();
  hud.phase.value = 'prelaunch';
  const units = signal<UnitSystem>('metric');
  const career = makeCareer(testUpgrades, unlimitedFuel);
  render(<Hud hud={hud} units={units} showFps={signal(false)} onPause={vi.fn()} career={career} active />);
  return { hud, units, career };
}

describe('Distance Run practice HUD', () => {
  it('retains live distance and normal fuel warnings with custom upgrades alone', () => {
    const { hud, career, units } = showPractice(true, false);
    expect(readout('This flight')).toContain('Practice');
    act(() => {
      hud.phase.value = 'cruise';
      hud.fuelFraction.value = 0.1;
      career.distance.value = 100;
      units.value = 'imperial';
    });
    expect(readout('This flight')).toContain('328 ft');
    expect(readout('This flight')).not.toContain('$');
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('10');
    expect(screen.getByText('LOW FUEL')).toBeTruthy();
  });

  it.each([false, true])('indicates unlimited fuel with custom upgrades set to %s', (custom) => {
    const { hud, career } = showPractice(custom, true);
    act(() => {
      hud.phase.value = 'cruise';
      hud.fuelFraction.value = 0;
      hud.throttle.value = 0.5;
      career.distance.value = 2576;
    });
    const meter = screen.getByRole('meter', { name: 'Unlimited fuel' });
    expect(meter.getAttribute('aria-valuenow')).toBe('100');
    expect(meter.getAttribute('aria-valuetext')).toBe('∞');
    expect(screen.queryByText('FUEL CRITICAL')).toBeNull();
    expect(screen.queryByText('SPEED HOLD')).toBeNull();
    expect(readout('This flight')).toContain('2,576 m');
    act(() => {
      hud.phase.value = 'crashed';
    });
    expect(readout('This flight')).toContain('Practice');
    act(() => {
      career.testUpgrades.value = false;
      career.unlimitedFuel.value = false;
      career.practice.value = false;
      career.runPractice.value = false;
      hud.phase.value = 'cruise';
      hud.fuelFraction.value = 0.75;
      career.earned.value = 32;
    });
    expect(readout('This flight')).toContain('+$32');
    expect(readout('This flight')).toContain('Distance');
    expect(screen.queryByText('Practice')).toBeNull();
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('75');
  });
});

describe('Hud', () => {
  it('shows metric values with units', () => {
    render(
      <Hud
        career={makeCareer()}
        hud={makeHud()}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={() => undefined}
      />,
    );
    expect(readout('Speed')).toContain('360');
    expect(readout('Speed')).toContain('km/h');
    expect(screen.getByText('100 m/s')).toBeTruthy();
    expect(readout('Altitude')).toContain('1000');
    expect(readout('Altitude')).toContain('m');
    expect(readout('G-load')).toContain('2.0');
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('50');
    expect(screen.queryByRole('meter', { name: 'Throttle' })).toBeNull();
    expect(screen.getByText('CRUISE')).toBeTruthy();
  });

  it('converts to imperial when units change', () => {
    const units = signal<UnitSystem>('metric');
    render(
      <Hud
        career={makeCareer()}
        hud={makeHud()}
        units={units}
        showFps={signal(false)}
        onPause={() => undefined}
      />,
    );
    act(() => {
      units.value = 'imperial';
    });
    expect(readout('Speed')).toContain('224');
    expect(readout('Speed')).toContain('mph');
    expect(screen.getByText('100 m/s')).toBeTruthy();
    expect(readout('Altitude')).toContain('3281');
    expect(readout('Altitude')).toContain('ft');
  });

  it('updates when hud signals change', () => {
    const hud = makeHud();
    render(
      <Hud
        career={makeCareer()}
        hud={hud}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={() => undefined}
      />,
    );
    act(() => {
      hud.speedMps.value = 200;
    });
    expect(readout('Speed')).toContain('720');
  });

  it('warns on low fuel', () => {
    const hud = makeHud();
    hud.fuelFraction.value = 0.1;
    render(
      <Hud
        career={makeCareer()}
        hud={hud}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={() => undefined}
      />,
    );
    expect(screen.getByText('LOW FUEL')).toBeTruthy();
  });

  it('shows FPS only when enabled', () => {
    const showFps = signal(false);
    render(
      <Hud
        career={makeCareer()}
        hud={makeHud()}
        units={signal<UnitSystem>('metric')}
        showFps={showFps}
        onPause={() => undefined}
      />,
    );
    expect(screen.queryByRole('group', { name: 'FPS' })).toBeNull();
    act(() => {
      showFps.value = true;
    });
    expect(readout('FPS')).toContain('60');
  });

  it('calls onPause and renders the controls slot', () => {
    const onPause = vi.fn();
    render(
      <Hud
        career={makeCareer()}
        hud={makeHud()}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={onPause}
        controlsSlot={<div data-testid="touch" />}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onPause).toHaveBeenCalled();
    expect(screen.getByTestId('touch')).toBeTruthy();
  });
});

it('offers text-only steering on mobile with no additional buttons', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  try {
    const { container } = render(
      <Hud
        active
        settings={{ ...DEFAULT_SETTINGS, gyroEnabled: false }}
        career={makeCareer()}
        hud={makeHud()}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={() => undefined}
      />,
    );
    expect(screen.getByText('Drag anywhere to steer')).toBeTruthy();
    expect(container.querySelector('.touch, .touch__stick, .touch__throttle')).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByRole('button', { name: /steer|throttle|thrust|launch/i })).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
