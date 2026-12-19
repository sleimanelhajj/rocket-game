// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/preact';
import type { DailyBoard } from '@/config/daily-challenges';
import { DailyChallenges, watchDate } from './daily-challenges';

const board: DailyBoard = {
  day: 0,
  tier: 0,
  goals: [
    { kind: 'flights', goal: 3, progress: 3, reward: 2 },
    { kind: 'distance', goal: 200, progress: 100, reward: 4 },
    { kind: 'repeat', goal: 2, progress: 1, thresholdM: 50, reward: 4 },
  ],
};
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('shows the daily goals, rewards, completion and actual imperial progress', () => {
  render(<DailyChallenges board={board} units="imperial" practice={false} />);
  const panel = screen.getByRole('region', { name: 'Daily challenges' });
  expect(panel.textContent).toContain('1/3');
  expect(panel.textContent).toContain('$8 available today');
  expect(panel.textContent).toContain('Paid');
  expect(panel.textContent).toContain('$2');
  expect(panel.textContent).toContain('328 ft');
  expect(panel.textContent).toContain('656 ft');
  expect(panel.textContent).toContain('Reach 164 ft');
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
});

it('distinguishes a completed board and retains the exact payouts on screen', () => {
  const goals = board.goals.map((g) => ({ ...g, progress: g.goal }));
  render(<DailyChallenges board={{ ...board, goals }} units="metric" practice={false} />);
  expect(screen.getByText('All rewards paid')).toBeTruthy();
  expect(screen.getAllByText(/^Paid \$/)).toHaveLength(3);
});

it('also refreshes the daily flight when UTC rolls over in an open workshop', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-19T23:59:58Z'));
  const refresh = vi.fn();
  const unmount = watchDate(refresh);
  vi.advanceTimersByTime(2000);
  unmount();
  expect(refresh).toHaveBeenCalledTimes(2);
});
it('explains practice, updates at midnight and removes its timer when hidden', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 58));
  const refresh = vi.fn();
  render(<DailyChallenges board={board} units="metric" practice />);
  const unmount = watchDate(refresh);
  expect(screen.getByText(/paused in practice/i)).toBeTruthy();
  expect(refresh).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(2000);
  expect(refresh).toHaveBeenCalledTimes(2);
  unmount();
  vi.advanceTimersByTime(86400000);
  window.dispatchEvent(new Event('focus'));
  expect(refresh).toHaveBeenCalledTimes(2);
});
