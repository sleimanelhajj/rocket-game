// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/preact';
import { signal } from '@preact/signals';
import type { CareerView } from '@/ui/app-shell/types';
import { CIVIC_CENTRES } from '@/config/city-sites';
import { TargetList } from './target-list';
import { MainMenu } from './main-menu';
afterEach(cleanup);
it('only offers Distance Run and Settings even with a legacy intro callback', () => {
  const actions = { onIntro: vi.fn(), onDistance: vi.fn(), onSettings: vi.fn() };
  render(<MainMenu {...actions} />);
  expect(screen.getAllByRole('button')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Distance Run' }));
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(actions.onDistance).toHaveBeenCalledOnce();
  expect(actions.onSettings).toHaveBeenCalledOnce();
});
it('previews even after completion, toggles off and restores the view on exit', () => {
  const previewCity = vi.fn();
  const view = {
    selected: signal(0),
    targets: [],
    cityNames: CIVIC_CENTRES.map((c) => c.name),
    previewCity,
  } as unknown as CareerView;
  const ui = render(<TargetList view={view} units="metric" />);
  const b = screen.getByText('Dunrock');
  fireEvent.click(b);
  expect(previewCity).toHaveBeenLastCalledWith(view.cityNames!.indexOf('Dunrock'));
  fireEvent.click(b);
  expect(previewCity).toHaveBeenLastCalledWith(null);
  fireEvent.click(b);
  fireEvent.click(screen.getByText('Stonecross'));
  expect(previewCity).toHaveBeenLastCalledWith(view.cityNames!.indexOf('Stonecross'));
  ui.unmount();
  expect(previewCity).toHaveBeenLastCalledWith(null);
});

it('shows the ground objective above the workshop with a separate visitor countdown and moving truck label', async () => {
  const { MissionBrief } = await import('./target-list');
  const { TARGETS } = await import('@/config/target-course');
  const target = TARGETS.find((t) => t.road)!;
  const view = {
    selected: signal(0),
    practice: signal(false),
    career: signal({ vehicle: 0 }),
    incoming: signal({ name: 'F-16 fighter', seconds: 25, hull: 90, reward: 150 }),
    targets: [{ ...target, range: 2000 }],
  } as unknown as CareerView;
  const ui = render(<MissionBrief view={view} units="metric" />);
  expect(ui.container.textContent).toContain(`04 / ${TARGETS.length}`);
  expect(ui.container.textContent).toContain(target.name);
  expect(ui.container.textContent).toContain('F-16 fighter · 25 s');
  ui.unmount();
  render(<TargetList view={view} units="metric" />);
  expect(screen.getByText(/Moving/)).toBeTruthy();
});
