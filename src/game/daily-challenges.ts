/** Pure calendar and scoring rules. Spec: docs/specs/daily-challenges.md. */
import type { Career } from '@/config/career';
import {
  DAILY_GOALS,
  DAILY_ROTATION,
  DAILY_TIERS,
  type DailyBoard,
  type DailyGoal,
} from '@/config/daily-challenges';

const MS_PER_DAY = 86_400_000;
const MAX_DAY = Date.UTC(9999, 11, 31) / MS_PER_DAY;

/** Keep the local date stable across daylight-saving transitions. */
export function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY;
}

function validCount(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= limit;
}

function boardFor(day: number, tier: number, saved: readonly unknown[], courseCleared: boolean): DailyBoard {
  const { distanceM, reward } = DAILY_TIERS[tier] ?? DAILY_TIERS[0];
  const rotation = DAILY_ROTATION[day % DAILY_ROTATION.length] ?? DAILY_ROTATION[0];
  const goals = rotation.map((slot, i): DailyGoal => {
    const kind = slot === 'target' && courseCleared ? 'flights' : slot;
    const { count } = DAILY_GOALS[kind];
    const goal = kind === 'distance' || kind === 'best' ? distanceM * count : count;
    const progress = saved[i];
    return {
      kind,
      goal,
      progress: validCount(progress, goal) ? progress : 0,
      thresholdM: kind === 'repeat' ? distanceM : undefined,
      reward: DAILY_GOALS[slot].multiplier * reward,
    };
  });
  return { day, tier, goals };
}

export function newBoard(day: number, levels: Career['levels'], courseCleared = false): DailyBoard {
  const level = Math.min(levels.fuel, levels.propulsion);
  const tier = DAILY_TIERS.reduce((chosen, row, i) => (level >= row.level ? i : chosen), 0);
  return boardFor(day, tier, [], courseCleared);
}

export function restoreBoard(
  day: number,
  levels: Career['levels'],
  raw: unknown,
  courseCleared = false,
): DailyBoard {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const saved = raw as Record<string, unknown>;
    if (
      validCount(saved.day, MAX_DAY) &&
      saved.day >= day &&
      validCount(saved.tier, DAILY_TIERS.length - 1) &&
      Array.isArray(saved.progress)
    ) {
      // A reset reopens the course, but today's flight counters still belong to today's board.
      const board = boardFor(saved.day, saved.tier, saved.progress, saved.courseCleared === true);
      if (courseCleared && board.goals.some((goal) => goal.kind === 'target' && goal.progress < goal.goal)) {
        return boardFor(saved.day, saved.tier, saved.progress, true);
      }
      return board;
    }
  }
  return newBoard(day, levels, courseCleared);
}

export function savedBoard(board: DailyBoard) {
  const progress = board.goals.map((goal) => goal.progress);
  const rotation = DAILY_ROTATION[board.day % DAILY_ROTATION.length];
  const replaced = rotation?.some((slot, i) => slot === 'target' && board.goals[i]?.kind === 'flights');
  return { day: board.day, tier: board.tier, progress, courseCleared: replaced || undefined };
}

function advanceGoal(goal: DailyGoal, metres: number, hit: boolean): number {
  switch (goal.kind) {
    case 'flights':
      return goal.progress + Number(metres >= 1);
    case 'distance':
      return goal.progress + metres;
    case 'best':
      return Math.max(goal.progress, metres);
    case 'repeat':
      return goal.progress + Number(metres >= (goal.thresholdM ?? Infinity));
    case 'target':
      return goal.progress + Number(hit);
  }
}

export function completeDaily(board: DailyBoard, metres: number, hit: boolean) {
  let bonus = 0;
  const goals = board.goals.map((goal) => {
    if (goal.progress === goal.goal) return goal;
    const progress = Math.min(goal.goal, advanceGoal(goal, metres, hit));
    if (progress === goal.goal) bonus += goal.reward;
    return { ...goal, progress };
  });
  return { board: { ...board, goals }, bonus };
}
