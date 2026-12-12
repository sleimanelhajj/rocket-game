/** Top-level loop/runtime constants. Spec: docs/specs/game-composition.md §5 */
export const GAME_CONFIG = Object.freeze({
  simStepSeconds: 1 / 60,
  maxStepsPerFrame: 5,
  /** Camera far plane = fog distance × this, so the sky dome at the far plane stays behind fog. */
  cameraFarMultiplier: 1.2,
  /** Exponential smoothing factor for the FPS readout. */
  fpsSmoothing: 0.05,
  /** Seconds between impact and the crash screen, so the explosion is seen (rocket-effects.md). */
  crashScreenDelayS: 1.6,
});
