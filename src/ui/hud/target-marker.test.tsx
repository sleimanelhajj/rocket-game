// @vitest-environment jsdom
import { act, cleanup, render, screen, fireEvent } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { DEFAULT_CAREER } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import { TargetMarker } from './target-marker';

afterEach(cleanup);
it('shows live range and wraps manual selection without passing input to the game', () => {
  const selected = signal(0);
  const view = {
    career: signal(DEFAULT_CAREER),
    selected,
    targets: TARGETS.map((t) => ({ ...t, x: 0, y: 0, z: 0, range: 80 })),
    marker: signal({ x: 48, y: 74, direction: null, distance: 24 }),
    runPractice: signal(false),
    selectTarget: (index: number) => {
      selected.value = index;
    },
  };
  const press = vi.fn();
  render(
    <div onPointerDown={press}>
      <TargetMarker units="imperial" view={view} />
    </div>,
  );
  expect(screen.getByText(/79 ft/)).toBeTruthy();
  expect(document.querySelector('.course-pin--scout')).toBeTruthy();
  const prev = screen.getByRole('button', { name: 'Previous target' });
  fireEvent.pointerDown(prev);
  expect(fireEvent.mouseDown(prev)).toBe(false);
  expect(press).not.toHaveBeenCalled();
  fireEvent.click(prev);
  expect(screen.getByText(/Marshal Voss/)).toBeTruthy();
  expect(screen.getByText('Sarmat required')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next target' }));
  expect(screen.getByText(/Advance scout/)).toBeTruthy();
});

it('toggles the incoming threat and restores the current site when it leaves', () => {
  const incoming = signal<{ name: string; seconds: number; hull: number; reward: number } | null>({
    name: 'Scout',
    seconds: 14,
    hull: 65,
    reward: 50,
  });
  const trackingIncoming = signal(false);
  const view = {
    career: signal(DEFAULT_CAREER),
    incoming,
    incomingMarker: signal({ x: 12, y: 45, direction: 1, distance: 331 }),
    trackingIncoming,
    selected: signal(0),
    targets: [{ ...TARGETS[0]!, x: 0, y: 0, z: 0, range: 80 }],
    marker: signal(null),
    runPractice: signal(false),
    trackIncoming() {
      trackingIncoming.value = true;
    },
    selectTarget() {
      trackingIncoming.value = false;
    },
  };
  render(<TargetMarker view={view} units="metric" />);
  expect(document.querySelector('.course-pin--raid.course-pin--edge')?.textContent).toMatch(/331 m/);
  expect(screen.getByText(/Launcher damaged.*65%/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next target' }));
  expect(screen.getByText('Scout')).toBeTruthy();
  act(() => {
    incoming.value = null;
  });
  expect(screen.getByText(new RegExp(TARGETS[0]!.name))).toBeTruthy();
});

it('checks the next unmet finale requirement and honours a loaned preview', () => {
  const career = signal(DEFAULT_CAREER);
  const nuclear = signal(false);
  const previewMission = signal<number | null>(null);
  const view = {
    career,
    nuclear,
    previewMission,
    selected: signal(0),
    selectTarget: vi.fn(),
    runPractice: signal(false),
    targets: [{ ...TARGETS.find((t) => t.id === 30)!, x: 0, y: 0, z: 0, range: 10500 }],
    marker: signal(null),
  };
  render(<TargetMarker units="metric" view={view} />);
  const upgrade = (warhead: number, owned = false, fuel = 0) =>
    act(() => {
      career.value = {
        ...DEFAULT_CAREER,
        vehicle: 4,
        nuclearOwned: owned,
        levels: { ...DEFAULT_CAREER.levels, warhead, fuel, propulsion: fuel },
      };
    });
  upgrade(39);
  expect(screen.getByText('Warhead 40')).toBeTruthy();
  upgrade(40);
  expect(screen.getByText('Buy Nuclear')).toBeTruthy();
  upgrade(40, true);
  expect(screen.getByText('Equip Nuclear')).toBeTruthy();
  act(() => {
    nuclear.value = true;
  });
  expect(screen.getByText('Fuel + Propulsion 40')).toBeTruthy();
  upgrade(40, false, 40);
  act(() => {
    previewMission.value = 30;
  });
  expect(screen.getByText('Hit the amber zone')).toBeTruthy();
});
