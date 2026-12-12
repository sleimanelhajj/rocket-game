/**
 * Holds the crash screen back for a moment so the impact explosion is visible. Spec: docs/specs/game-composition.md §5
 */
export interface CrashDelay<T> {
  start(payload: T): void;
  /** Advances time; returns the payload exactly once when the delay has passed. */
  tick(dtS: number): T | null;
  cancel(): void;
}

export function createCrashDelay<T>(delayS: number): CrashDelay<T> {
  let pending: { payload: T; elapsed: number } | null = null;
  return {
    start(payload) {
      pending = { payload, elapsed: 0 };
    },
    tick(dtS) {
      if (!pending) return null;
      pending.elapsed += dtS;
      if (pending.elapsed < delayS) return null;
      const { payload } = pending;
      pending = null;
      return payload;
    },
    cancel() {
      pending = null;
    },
  };
}
