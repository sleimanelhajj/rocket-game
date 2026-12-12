/** Fictional movement and challenge values for Distance Run. Spec: arc-run.md §3. */
export const ARC = {
  overloadSeconds: 0.8,
  // Game pacing thresholds for the HUD challenge, independent of the Play sandbox.
  load: { startsAt: 38, fullAt: 51, fullTurn: 0.11 },
  startAngle: 20,
  maxAngle: 85,
  tankSeconds: 4,
  jumpSeconds: 0.32,
  pace: 31.5,
  speeds: [1, 1.2, 1.45, 1.75],
  fall: 10,
  slowFallSpeed: 6,
  slowFallSeconds: 6,
  slowFallFadeS: 2,
  paceResponse: 1.6,
  glideResponse: 1.9,
  pitchShare: [0.15, 0.75, 0.75, 1],
  starterRoll: 0.15,
  starterYaw: 0.12 / 0.65,
  damage: { tipSteering: 0.8, surfaceSteering: 0.2, tipPace: 0.4, tipSlowdown: 0.85 },
} as const;
