/**
 * Edge helpers so launch fires exactly once per physical press. Spec: docs/specs/controls.md §2.2.4
 */

/** For event-driven devices: latches a press until consumed; ignores auto-repeat while held. */
export class PressLatch {
  private held = false;
  private pending = false;

  press(): void {
    if (this.held) return;
    this.held = true;
    this.pending = true;
  }

  release(): void {
    this.held = false;
  }

  /** True once per press (also for a press+release between two samples). */
  consume(): boolean {
    const p = this.pending;
    this.pending = false;
    return p;
  }

  reset(): void {
    this.held = false;
    this.pending = false;
  }
}

/** For polled devices: rising-edge detector on a boolean level. */
export class EdgeDetector {
  private last = false;

  update(level: boolean): boolean {
    const rising = level && !this.last;
    this.last = level;
    return rising;
  }
}
