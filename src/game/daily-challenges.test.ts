import { DEFAULT_CAREER } from '@/config/career';
import { completeDaily, dayNumber, newBoard, restoreBoard } from './daily-challenges';

const starter = DEFAULT_CAREER.levels;
const maxed = { ...starter, fuel: 40, propulsion: 40, controls: 40, income: 40, structure: 2 };

it('uses the local calendar across midnight, month and leap-day boundaries', () => {
  expect(dayNumber(new Date(1970, 0, 1, 23, 59))).toBe(0);
  const leap = dayNumber(new Date(2024, 1, 29, 23, 59));
  expect(dayNumber(new Date(2024, 2, 1))).toBe(leap + 1);
  expect(dayNumber(new Date(2024, 1, 28))).toBe(leap - 1);
});

it('rotates unique objectives over five days and scales difficulty with both owned levels', () => {
  const lineup = (day: number) =>
    newBoard(day, starter)
      .goals.map((g) => g.kind)
      .sort()
      .join(',');
  expect(new Set([0, 1, 2, 3, 4].map(lineup)).size).toBe(5);
  expect(lineup(0)).toBe(lineup(5));
  expect(newBoard(0, { ...maxed, fuel: 0 })).toEqual(newBoard(0, starter));
  expect(newBoard(0, { ...maxed, propulsion: 3 }).tier).toBe(0);
  expect(newBoard(0, maxed).goals).toMatchObject([
    { kind: 'flights', goal: 3, reward: 2000 },
    { kind: 'distance', goal: 48000, reward: 4000 },
    { kind: 'repeat', goal: 2, thresholdM: 12000, reward: 4000 },
  ]);
});

it('distinguishes total distance, completed flights and attempts over a threshold', () => {
  let board = newBoard(0, starter);
  for (const [distance, bonus] of [
    [0, 0],
    [49, 0],
    [50, 0],
    [101, 10],
    [101, 0],
  ] as const) {
    const next = completeDaily(board, distance, false);
    expect(next.bonus).toBe(bonus);
    board = next.board;
  }
  expect(board.goals.map((g) => g.progress)).toEqual([3, 200, 2]);
});

it('counts the best single attempt separately and pays only when a goal first completes', () => {
  const board = newBoard(1, starter);
  const first = completeDaily(board, 60, true);
  expect(first.bonus).toBe(6);
  const second = completeDaily(first.board, 55, true);
  expect(second.bonus).toBe(0);
  expect(second.board.goals.map((g) => g.progress)).toEqual([115, 60, 1]);
  expect(completeDaily(second.board, 101, false).bonus).toBe(8);
});

it('recomputes trusted rewards and reads only valid same-day progress', () => {
  const saved = { day: 6, tier: 0, progress: [77, -1, 1], reward: 9000 };
  const restored = restoreBoard(6, maxed, saved);
  expect(restored.goals.map((g) => g.progress)).toEqual([77, 0, 1]);
  expect(restored.goals.map((g) => g.reward)).toEqual([4, 4, 6]);
  expect(restoreBoard(7, maxed, saved)).toEqual(newBoard(7, maxed));
  for (const value of [null, [], 'bad', { ...saved, tier: 99 }, { ...saved, day: Infinity }]) {
    expect(restoreBoard(6, maxed, value)).toEqual(newBoard(6, maxed));
  }
});
