/** Bounded, in-memory flight recording. Spec: flight-presentation.md. */
import { signal, batch } from '@preact/signals';
import { Quaternion, Vector3 } from 'three';
import type { KinematicSnapshot } from '@/core';
import { sanitizeOptions, type CameraChoice, type FlightOptionsState } from '@/config/flight-options';

const KEY = 'flight.presentation.v1';
const MAX_FRAMES = 4096;
const SAMPLE_INTERVAL = 1 / 20;
function load() {
  try {
    return sanitizeOptions(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return sanitizeOptions(null);
  }
}
interface Sample extends KinematicSnapshot {
  steering: { pitch: number; yaw: number; roll: number };
  t: number;
  boosterAttached: boolean;
  damageAgeS?: number;
  throttle: number;
}
function pose(): Sample {
  return {
    position: new Vector3(),
    orientation: new Quaternion(),
    velocity: new Vector3(),
    t: 0,
    boosterAttached: false,
    throttle: 0,
    steering: { pitch: 0, yaw: 0, roll: 0 },
  };
}
export function createFlightPresentation(reduceMotion: () => boolean = () => false) {
  const options = signal(load());
  const replayAvailable = signal(false);
  const replaying = signal(false);
  const paused = signal(false);
  const replayCamera = signal<CameraChoice>('orbit');
  const cursor = signal(0);
  const duration = signal(0);
  const frames: Sample[] = [];
  const result = pose();
  let interval = SAMPLE_INTERVAL;
  let elapsed = 0;
  let index = 0;
  function seek(time: number) {
    if (!Number.isFinite(time)) return;
    cursor.value = Math.min(duration.peek(), Math.max(0, time));
  }
  function startReplay() {
    if (!replayAvailable.peek()) return;
    batch(() => {
      if (!replaying.peek())
        replayCamera.value =
          reduceMotion() || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ? 'wide'
            : 'orbit';
      cursor.value = 0;
      replaying.value = true;
      paused.value = false;
    });
  }
  function stopReplay() {
    replaying.value = false;
    paused.value = false;
  }
  return {
    options,
    replayAvailable,
    replaying,
    replayCamera,
    paused,
    cursor,
    duration,
    update(patch: Partial<FlightOptionsState>) {
      options.value = sanitizeOptions({ ...options.peek(), ...patch });
      try {
        localStorage.setItem(KEY, JSON.stringify(options.peek()));
      } catch {
        /* Session-only settings. */
      }
    },
    get count() {
      return frames.length;
    },
    record(
      snapshot: KinematicSnapshot,
      dt: number,
      finished: boolean,
      boosterAttached = false,
      throttle = 0,
      damageAgeS?: number,
      steering?: Sample['steering'],
    ) {
      if (replayAvailable.peek()) return;
      if (frames.length) elapsed += dt;
      if (frames.length && !finished && elapsed - frames[frames.length - 1]!.t < interval - 1e-8) return;
      // Retain the first frame, halve sample density and leave space for the final frame.
      if (frames.length >= MAX_FRAMES) {
        for (let i = 1; i < MAX_FRAMES / 2; i++) frames[i] = frames[i * 2]!;
        frames.length = MAX_FRAMES / 2;
        interval *= 2;
      }
      const sample = pose();
      sample.position.copy(snapshot.position);
      sample.orientation.copy(snapshot.orientation);
      sample.velocity.copy(snapshot.velocity);
      sample.t = elapsed;
      sample.boosterAttached = boosterAttached;
      sample.throttle = throttle;
      sample.damageAgeS = damageAgeS;
      if (steering) Object.assign(sample.steering, steering);
      frames.push(sample);
      if (finished) {
        duration.value = elapsed;
        replayAvailable.value = frames.length > 1;
      }
    },
    seek,
    startReplay,
    stopReplay,
    changeAngle(mode: CameraChoice) {
      replayCamera.value = mode;
    },
    togglePause() {
      if (cursor.peek() >= duration.peek()) startReplay();
      else paused.value = !paused.peek();
    },
    advance(dt: number) {
      if (!replaying.peek()) return null;
      if (!paused.peek()) seek(cursor.peek() + Math.min(0.1, dt));
      const t = cursor.peek();
      if (t >= duration.peek()) paused.value = true;
      while (index > 0 && frames[index]!.t > t) index--;
      while (index < frames.length - 2 && frames[index + 1]!.t < t) index++;
      const a = frames[index]!,
        b = frames[index + 1]!;
      const f = (t - a.t) / (b.t - a.t);
      result.t = t;
      result.position.lerpVectors(a.position, b.position, f);
      result.orientation.slerpQuaternions(a.orientation, b.orientation, f);
      result.velocity.lerpVectors(a.velocity, b.velocity, f);
      for (const axis of ['pitch', 'yaw', 'roll'] as const) {
        result.steering[axis] = a.steering[axis] + (b.steering[axis] - a.steering[axis]) * f;
      }
      const current = f < 1 ? a : b;
      result.boosterAttached = current.boosterAttached;
      result.damageAgeS = current.damageAgeS;
      result.throttle = current.throttle;
      return result;
    },
    reset() {
      stopReplay();
      frames.length = 0;
      elapsed = index = 0;
      interval = SAMPLE_INTERVAL;
      cursor.value = duration.value = 0;
      replayAvailable.value = false;
    },
  };
}
