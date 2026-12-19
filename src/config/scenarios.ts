/** UTC rotation and loaners. See docs/specs/play-modes.md. */
import { DEFAULT_CAREER, PRICES, TRACKS, trackCap } from './career';

export type PlayMode = 'daily' | 'sandbox' | null;
export interface Scenario {
  readonly day: number;
  readonly vehicle: number;
  readonly metric: 'distance' | 'altitude' | 'landing';
  readonly goalM: number;
  readonly toleranceM: number;
  readonly bestM: number | null;
  readonly complete: boolean;
}
const rotation = [
  { vehicle: 0, metric: 'distance', goalM: 750, toleranceM: 0 },
  { vehicle: 1, metric: 'altitude', goalM: 600, toleranceM: 0 },
  { vehicle: 2, metric: 'landing', goalM: 4500, toleranceM: 350 },
  { vehicle: 3, metric: 'distance', goalM: 7000, toleranceM: 0 },
  { vehicle: 4, metric: 'altitude', goalM: 3000, toleranceM: 0 },
] as const;

export function scenarioFor(day: number, bestM: number | null): Scenario {
  const goal = rotation[day % rotation.length] ?? rotation[0];
  const complete =
    bestM !== null &&
    (goal.metric === 'landing' ? Math.abs(bestM - goal.goalM) <= goal.toleranceM : bestM >= goal.goalM);
  return { ...goal, day, bestM, complete };
}

export function loaner(vehicle: number, capped = false) {
  const levels = { ...DEFAULT_CAREER.levels };
  const profile = { ...DEFAULT_CAREER, vehicle };
  for (const track of TRACKS) levels[track] = capped ? trackCap(profile, track) : PRICES[track].length;
  return { vehicle, levels };
}
