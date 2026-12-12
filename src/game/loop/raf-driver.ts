import type { FixedStepLoop } from '@/core';

/** Drives a FixedStepLoop from requestAnimationFrame. Clamps huge gaps (tab switch). */
export function startRafDriver(loop: FixedStepLoop, maxFrameSeconds = 0.25): () => void {
  let last = performance.now();
  let handle = 0;
  const frame = (now: number): void => {
    const elapsed = Math.min((now - last) / 1000, maxFrameSeconds);
    last = now;
    loop.advance(elapsed);
    handle = requestAnimationFrame(frame);
  };
  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
