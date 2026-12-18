/** Read-only Distance Run result. Spec: flight-history.md. */
export interface FlightReport {
  readonly peakSpeedMps: number;
  readonly peakAltitudeM: number;
  readonly peakDistanceM: number;
}
