/** Fixed-step Distance Run peaks. See docs/specs/flight-history.md. */
import { signal } from '@preact/signals';
import type { FlightReport } from '@/core/flight-history';
import type { ArcRun } from '@/sim/arc-run';

type Source = Pick<ArcRun, 'phase' | 'distance' | 'velocity' | 'altitudeM'>;

export function createFlightHistory() {
  const report = signal<FlightReport | null>(null);
  let active = false,
    sampled = false;
  let peakDistanceM = 0,
    peakSpeedMps = 0,
    peakAltitudeM = 0;

  function close() {
    if (active && sampled) report.value = { peakDistanceM, peakSpeedMps, peakAltitudeM };
    active = false;
  }

  return {
    view: { report },
    begin() {
      report.value = null;
      peakDistanceM = peakSpeedMps = peakAltitudeM = 0;
      active = true;
      sampled = false;
    },
    record(run: Source) {
      if (!active || run.phase === 'prelaunch') return;
      sampled = true;
      peakDistanceM = Math.max(peakDistanceM, run.distance);
      peakSpeedMps = Math.max(peakSpeedMps, run.velocity.length());
      peakAltitudeM = Math.max(peakAltitudeM, run.altitudeM);
      if (run.phase === 'crashed') close();
    },
    close,
  };
}
