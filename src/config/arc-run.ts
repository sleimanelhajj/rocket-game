/** Fictional movement and challenge values for Distance Run. Spec: arc-run.md §3. */
export const ARC = {
  overloadSeconds: 0.8,
  // Game pacing thresholds for the HUD challenge, independent of the Play sandbox.
  load: { startsAt: 180, fullAt: 600, fullTurn: 0.14 },
  startAngle: 20,
  maxAngle: 85,
  ignitionSeconds: 0.5,
  hold: 0.5,
  departResponse: 0.18,
  coastResponse: 0.125,
  descentFraction: 0.45,
  terminal: { base: 120, perLevel: 7.5, coastS: 2, blendS: 2, response: 0.25 },
  // Visual pitch offset by control stage. The movement direction stays independent.
  emptyPose: { easeS: 3, offsetDeg: [12, 20, 28, 40] },
  fall: 10,
  slowFallSpeed: 6,
  slowFallSeconds: 6,
  slowFallFadeS: 2,
  glideResponse: 1.9,
  starterResponse: 1.1,
  starterPitch: 0.155,
  starterRoll: 0.15,
  starterYaw: 0.12 / 0.65,
  damage: { tipSteering: 0.8, surfaceSteering: 0.2, tipPace: 0.4, tipSlowdown: 0.85 },
} as const;

/** Make balance reachable with holds, fixed steps, analog sticks and touch. */
export const holdsSpeed = (throttle: number) => throttle >= 0.48 && throttle <= 0.52;
