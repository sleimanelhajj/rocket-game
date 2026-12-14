// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { TARGETS } from '@/config/target-course';
import { TargetMarker } from './target-marker';

afterEach(cleanup);
it('shows live range and wraps manual selection without passing input to the game', () => {
  const selected = signal(0);
  const view = {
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
  const prev = screen.getByRole('button', { name: 'Previous target' });
  fireEvent.pointerDown(prev);
  expect(fireEvent.mouseDown(prev)).toBe(false);
  expect(press).not.toHaveBeenCalled();
  fireEvent.click(prev);
  expect(screen.getByText(/Missile defence battery/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next target' }));
  expect(screen.getByText(/Tank/)).toBeTruthy();
});

it('cycles through the sky ring and back to the first ground target in either direction', () => {
  const selected = signal(0);
  const followRings = signal(false);
  const targets = TARGETS.map((t) => ({ ...t, x: 0, y: 0, z: 0, range: 80 }));
  const view = {
    selected,
    targets,
    followRings,
    marker: signal(null),
    runPractice: signal(false),
    ringTarget: signal({ ...targets[0]!, name: 'Sky ring' }),
    trackRings: () => {
      followRings.value = true;
    },
    selectTarget(index: number) {
      selected.value = index;
      followRings.value = false;
    },
  };
  render(<TargetMarker units="imperial" view={view} />);
  const prev = screen.getByRole('button', { name: 'Previous target' });
  const next = screen.getByRole('button', { name: 'Next target' });
  fireEvent.click(prev);
  expect(screen.getByText(/Sky ring/)).toBeTruthy();
  fireEvent.click(next);
  expect(selected.value).toBe(0);
  expect(followRings.value).toBe(false);
  fireEvent.click(prev);
  fireEvent.click(prev);
  expect(selected.value).toBe(targets.length - 1);
  fireEvent.click(next);
  expect(screen.getByText(/Sky ring/)).toBeTruthy();
});
