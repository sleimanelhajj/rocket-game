/**
 * Fixed-timestep loop with render interpolation. Spec: docs/specs/architecture.md §3
 * Pure: time is pushed in via advance(); the browser adapter (raf) lives in game/.
 */
export interface FixedStepLoopOptions {
  readonly stepSeconds: number;
  readonly maxStepsPerFrame: number;
  readonly onStep: (dtSeconds: number) => void;
  /** alpha in [0,1): how far between previous and current sim state to render */
  readonly onRender: (alpha: number, frameSeconds: number) => void;
}

export interface FixedStepLoop {
  advance(elapsedSeconds: number): void;
  setPaused(paused: boolean): void;
  readonly paused: boolean;
}

export function createFixedStepLoop(opts: FixedStepLoopOptions): FixedStepLoop {
  let accumulator = 0;
  let paused = false;

  return {
    advance(elapsedSeconds) {
      if (!paused) {
        accumulator += Math.max(0, elapsedSeconds);
        let steps = 0;
        while (accumulator >= opts.stepSeconds && steps < opts.maxStepsPerFrame) {
          opts.onStep(opts.stepSeconds);
          accumulator -= opts.stepSeconds;
          steps++;
        }
        if (steps === opts.maxStepsPerFrame) accumulator = Math.min(accumulator, opts.stepSeconds);
      }
      opts.onRender(accumulator / opts.stepSeconds, elapsedSeconds);
    },
    setPaused(p) {
      paused = p;
      if (p) accumulator = 0;
    },
    get paused() {
      return paused;
    },
  };
}
