// @vitest-environment jsdom
import { signal } from '@preact/signals';
import { cleanup, render, screen } from '@testing-library/preact';
import { DEFAULT_CAREER } from '@/config/career';
import { droneAirframe } from '@/config/drone-airframes';
import { fuelCapacity, speedLimit } from '@/config/progression';
import type { CareerView, UiActions } from '../app-shell/types';
import { emptyCourseView } from '../course-view.fixture';
import { TargetMarker } from '../hud/target-marker';
import { TargetList } from './target-list';
import { workshopGuidance } from './flight-guidance';
import { PlayModePanel } from './play-modes';
import { Garage } from './garage';
import { Payload } from './payload';

afterEach(cleanup);

function drone(vehicle: number) {
  return {
    ...emptyCourseView(),
    career: signal({ ...DEFAULT_CAREER, drone: true, vehicle }),
    waitingForSarmat: signal(true),
    practice: signal(false),
    unlimitedFuel: signal(false),
    canUndoReset: signal(false),
    testUpgrades: signal(false),
    persistent: signal(true),
    runPractice: signal(false),
    setNuclear: vi.fn(),
  } as unknown as CareerView;
}

it('names the last drone throughout the locked course', () => {
  const view = drone(4);
  const guidance = workshopGuidance(view, 'metric');
  expect(guidance.objective).toContain('S-70');
  expect(guidance.message).toContain('S-70');
  render(
    <>
      <TargetList view={view} units="metric" />
      <TargetMarker view={view} units="metric" />
    </>,
  );
  expect(screen.getAllByText(/Unlock S-70/)).toHaveLength(2);
});

it.each([4, 5])('offers all six sandbox drones and gates the payload for index %i', (vehicle) => {
  const view = drone(vehicle);
  render(
    <>
      <PlayModePanel view={view} units="metric" actions={{} as UiActions} results={false} />
      <Payload view={view} />
    </>,
  );
  expect(screen.getAllByRole('option')).toHaveLength(6);
  expect(screen.getByRole('option', { name: /S-70/ }).getAttribute('value')).toBe('5');
  expect(!!screen.queryByText('Nuclear')).toBe(vehicle === 5);
  expect(!!screen.queryByText('Nuclear warhead')).toBe(vehicle === 5);
});

it('keeps the final vehicle purchase and six practice options in the shared garage', () => {
  const view = drone(4);
  const props = {
    view,
    units: 'metric' as const,
    actions: {} as UiActions,
    results: false,
    overloaded: false,
  };
  const garage = render(<Garage {...props} />);
  expect(screen.getByRole('button', { name: /Buy vehicle S-70/ })).toBeTruthy();
  expect(screen.queryByText('Nuclear warhead')).toBeNull();
  garage.rerender(
    <Garage {...props} view={{ ...view, practice: signal(true), testUpgrades: signal(true) }} />,
  );
  expect(screen.getByRole('combobox', { name: 'Practice drone' })).toBeTruthy();
  expect(screen.getAllByRole('option')).toHaveLength(6);
});

it.each([0, 1, 2, 3, 4, 5])('shows the real time and travel speed for drone %i', (vehicle) => {
  render(
    <Garage
      view={drone(vehicle)}
      units="metric"
      actions={{} as UiActions}
      results={false}
      overloaded={false}
    />,
  );
  const scale = droneAirframe(vehicle).speedScale;
  const duration = (level: number) => Number((fuelCapacity(level, vehicle, true) / scale).toFixed(1));
  const speed = (level: number) => Math.round(speedLimit(level) * scale);
  expect(screen.getByText(`${duration(0)} → ${duration(1)} s`)).toBeTruthy();
  expect(screen.getByText(`${speed(0)} → ${speed(1)} m/s`)).toBeTruthy();
});
