/** Sandbox loaners. See docs/specs/play-modes.md. */
import { DEFAULT_CAREER, PRICES, TRACKS, trackCap } from './career';

export type PlayMode = 'sandbox' | null;

export function loaner(vehicle: number, capped = false) {
  const levels = { ...DEFAULT_CAREER.levels };
  const profile = { ...DEFAULT_CAREER, vehicle };
  for (const track of TRACKS) levels[track] = capped ? trackCap(profile, track) : PRICES[track].length;
  return { vehicle, levels };
}
