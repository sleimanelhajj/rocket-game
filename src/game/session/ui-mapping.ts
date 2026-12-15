/** Translates sim vocabulary to UI vocabulary. Spec: docs/specs/game-composition.md §4 */
import type { CrashCause as SimCrashCause } from '@/sim';
import type { CrashCause as UiCrashCause } from '@/game/stores';

/** A missile that ran dry and fell into terrain/water counts as a fuel failure; leaving the map stays 'bounds'. */
export function toUiCrashCause(cause: SimCrashCause, outOfFuel: boolean): UiCrashCause {
  if (cause === 'outOfBounds') return 'bounds';
  if (outOfFuel) return 'fuel';
  return cause === 'ground' ? 'terrain' : 'water';
}
