/** Read-only Distance Run result and replay. Spec: flight-history.md. */
export interface FlightReport {
  readonly peakSpeedMps: number;
  readonly peakAltitudeM: number;
  readonly peakDistanceM: number;
}

/** Compact keyframes in world coordinates. */
export type GhostKeyframe = readonly [
  timeS: number,
  x: number,
  y: number,
  z: number,
  qx: number,
  qy: number,
  qz: number,
  qw: number,
];
export type GhostTrack = readonly GhostKeyframe[];
