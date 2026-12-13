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
