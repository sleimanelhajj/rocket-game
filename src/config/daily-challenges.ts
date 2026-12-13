/** Rotation and payouts for Distance Run. Spec: docs/specs/daily-challenges.md §3. */
export const DAILY_TIERS = [
  { level: 0, distanceM: 50, reward: 2 },
  { level: 4, distanceM: 120, reward: 5 },
  { level: 10, distanceM: 250, reward: 14 },
  { level: 16, distanceM: 600, reward: 50 },
  { level: 22, distanceM: 1200, reward: 140 },
  { level: 28, distanceM: 3000, reward: 500 },
  { level: 34, distanceM: 6000, reward: 1000 },
  { level: 40, distanceM: 12000, reward: 2000 },
] as const;

export const DAILY_GOALS = {
  flights: { count: 3, multiplier: 1 },
  distance: { count: 4, multiplier: 2 },
  best: { count: 2, multiplier: 2 },
  repeat: { count: 2, multiplier: 2 },
  target: { count: 1, multiplier: 3 },
} as const;

export type DailyKind = keyof typeof DAILY_GOALS;

export const DAILY_ROTATION = [
  ['flights', 'distance', 'repeat'],
  ['distance', 'best', 'target'],
  ['flights', 'repeat', 'best'],
  ['repeat', 'distance', 'target'],
  ['flights', 'distance', 'best'],
] as const satisfies readonly (readonly DailyKind[])[];

export interface DailyGoal {
  readonly kind: DailyKind;
  readonly goal: number;
  readonly progress: number;
  readonly thresholdM?: number;
  readonly reward: number;
}

export interface DailyBoard {
  readonly day: number;
  readonly tier: number;
  readonly goals: readonly DailyGoal[];
}
