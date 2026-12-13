/** Frame pacing for the 3D buffer only. See graphics-settings.md §9. */
export class AdaptiveResolution {
  private reduction = 0;
  private seconds = 0;
  private frames = 0;
  private missed = 0;
  private slowWindows = 0;
  private smoothWindows = 0;

  reset(): void {
    this.reduction = 0;
    this.clearWindow();
    this.slowWindows = this.smoothWindows = 0;
  }

  private clearWindow(): void {
    this.seconds = this.frames = this.missed = 0;
  }

  /** Returns a multiplier of the user's capped device pixel ratio. */
  update(frameS: number, active: boolean): number {
    if (!active) {
      this.reset();
      return 1;
    }
    if (!(frameS > 0 && frameS < 0.2)) {
      this.clearWindow();
      this.slowWindows = this.smoothWindows = 0;
      return 1 - this.reduction / 10;
    }
    this.seconds += frameS;
    this.frames++;
    if (frameS > 0.020) this.missed++;
    if (this.seconds >= 0.5) {
      // A single upload or shader compile shouldn't trigger a resize.
      this.slowWindows = this.missed > 1 && this.missed >= this.frames * 0.2 ? this.slowWindows + 1 : 0;
      this.smoothWindows = this.seconds / this.frames < 0.018 && this.missed <= 1 ? this.smoothWindows + 1 : 0;
      this.clearWindow();
      if (this.slowWindows >= 2) {
        this.reduction = Math.min(3, this.reduction + 1);
        this.slowWindows = 0;
      } else if (this.smoothWindows >= 8) {
        this.reduction = Math.max(0, this.reduction - 1);
        this.smoothWindows = 0;
      }
    }
    return 1 - this.reduction / 10;
  }
}
