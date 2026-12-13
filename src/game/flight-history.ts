/** Distance Run peaks and one browser-local replay. Spec: flight-history.md. */
import { computed, signal } from '@preact/signals';
import type { FlightReport, GhostKeyframe, GhostTrack } from '@/core/flight-history';
import type { ArcRun } from '@/sim/arc-run';

const REPLAY_KEY = 'missile-launcher:ghost:v1';
const ENABLED_KEY = 'missile-launcher:ghost-enabled:v1';
const SAMPLE_S = 0.1;
const MAX_POINTS = 2048;
const MAX_COORDINATE_M = 1_000_000;
type Source = Pick<
  ArcRun,
  'phase' | 'ageS' | 'distance' | 'position' | 'visualOrientation' | 'velocity' | 'altitudeM'
>;

function validTrack(value: unknown): value is GhostTrack {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_POINTS) return false;
  let previous = -1;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 8 || !row.every(Number.isFinite)) return false;
    const [t, x, y, z, qx, qy, qz, qw] = row;
    if (t <= previous || (previous === -1 && t !== 0)) return false;
    if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > MAX_COORDINATE_M) return false;
    if (Math.abs(Math.hypot(qx, qy, qz, qw) - 1) > 0.001) return false;
    previous = t;
  }
  return true;
}

function load(best: number) {
  let enabled = true;
  try {
    enabled = localStorage.getItem(ENABLED_KEY) !== 'off';
    const raw = localStorage.getItem(REPLAY_KEY);
    // Bound parsing work even if another page on the origin wrote an invalid save.
    if (raw && raw.length <= MAX_POINTS * 128 && best > 0) {
      const data = JSON.parse(raw);
      if (data?.best === best && validTrack(data.track)) return { enabled, track: data.track };
    }
  } catch {
    // A corrupt recording must not undo the user's visibility preference.
  }
  return { enabled, track: null };
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Keep this session's replay available if the browser blocks storage.
  }
}

const cm = (n: number) => Math.round(n * 100) / 100;
const part = (n: number) => Math.round(n * 10000) / 10000;
function keyframe(run: Source): GhostKeyframe {
  const { position: p, visualOrientation: q } = run;
  return [
    Math.round(run.ageS * 1000) / 1000,
    cm(p.x),
    cm(p.y),
    cm(p.z),
    part(q.x),
    part(q.y),
    part(q.z),
    part(q.w),
  ];
}

class Attempt {
  readonly poses?: GhostKeyframe[];
  private peakDistanceM = 0;
  private peakSpeedMps = 0;
  private peakAltitudeM = 0;
  private stepS = SAMPLE_S;
  private lastPoseS = -1;
  private last?: Source;

  constructor(
    readonly best: number,
    practice: boolean,
  ) {
    if (!practice) this.poses = [];
  }

  record(run: Source) {
    this.last = run;
    this.peakDistanceM = Math.max(this.peakDistanceM, run.distance);
    this.peakSpeedMps = Math.max(this.peakSpeedMps, run.velocity.length());
    this.peakAltitudeM = Math.max(this.peakAltitudeM, run.altitudeM);
    if (this.poses && run.ageS + 1e-8 >= this.poses.length * this.stepS) this.capture(this.poses, run);
  }

  private capture(poses: GhostKeyframe[], run: Source) {
    if (poses.length >= MAX_POINTS) {
      for (let i = 1; i < MAX_POINTS / 2; i++) poses[i] = poses[2 * i]!;
      poses.length = MAX_POINTS / 2;
      this.stepS *= 2;
    }
    poses.push(keyframe(run));
    this.lastPoseS = run.ageS;
  }

  finish(): FlightReport | undefined {
    const run = this.last;
    if (!run) return;
    if (this.poses && this.lastPoseS !== run.ageS) this.capture(this.poses, run);
    const { peakSpeedMps, peakAltitudeM, peakDistanceM } = this;
    return { peakSpeedMps, peakAltitudeM, peakDistanceM };
  }
}

export function createFlightHistory(bestMetres: number) {
  const saved = load(bestMetres);
  const bestTrack = signal<GhostTrack | null>(saved.track);
  const ghostEnabled = signal(saved.enabled);
  const report = signal<FlightReport | null>(null);
  let current: Attempt | undefined;

  function close() {
    const attempt = current;
    if (!attempt) return;
    current = undefined;
    const result = attempt.finish();
    if (!result) return;
    report.value = result;
    const best = Math.floor(result.peakDistanceM);
    if (!attempt.poses || best <= 0 || best < attempt.best) return;
    if (best === attempt.best && bestTrack.peek()) return;
    if (!validTrack(attempt.poses)) return;
    bestTrack.value = attempt.poses;
    save(REPLAY_KEY, JSON.stringify({ best, track: attempt.poses }));
  }

  return {
    view: {
      report,
      ghostEnabled,
      hasGhost: computed(() => bestTrack.value !== null),
      setGhostEnabled(enabled: boolean) {
        ghostEnabled.value = enabled;
        save(ENABLED_KEY, enabled ? 'on' : 'off');
      },
    },
    get ghost() {
      return current && ghostEnabled.peek() ? bestTrack.peek() : null;
    },
    begin(best: number, practice: boolean) {
      close();
      report.value = null;
      current = new Attempt(best, practice);
    },
    record(run: Source) {
      if (!current || run.phase === 'prelaunch') return;
      current.record(run);
      if (run.phase === 'crashed') close();
    },
    close,
  };
}
