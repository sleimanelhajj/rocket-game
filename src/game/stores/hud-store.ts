/** HUD signal store + rate-limited publisher. Spec: docs/specs/hud.md */
import { batch, signal, type Signal } from '@preact/signals';
import type { HudView } from '@/ui/hud/types';

/** Max HUD updates per second (spec: hud.md §3). */
export const HUD_PUBLISH_HZ = 20;
const MS_PER_S = 1000;

export interface HudSnapshot {
  readonly speedMps: number;
  readonly altitudeM: number;
  readonly fuelFraction: number;
  readonly throttle: number;
  readonly gLoad: number;
  readonly phase: string;
  readonly fps: number;
}

export const INITIAL_HUD: HudSnapshot = Object.freeze({
  speedMps: 0,
  altitudeM: 0,
  fuelFraction: 1,
  throttle: 0,
  gLoad: 1,
  phase: 'prelaunch',
  fps: 0,
});

export interface HudStore extends HudView {
  publish(snapshot: Partial<HudSnapshot>): void;
  reset(): void;
}

export function createHudStore(): HudStore {
  const s: { [K in keyof HudSnapshot]: Signal<HudSnapshot[K]> } = {
    speedMps: signal(INITIAL_HUD.speedMps),
    altitudeM: signal(INITIAL_HUD.altitudeM),
    fuelFraction: signal(INITIAL_HUD.fuelFraction),
    throttle: signal(INITIAL_HUD.throttle),
    gLoad: signal(INITIAL_HUD.gLoad),
    phase: signal(INITIAL_HUD.phase),
    fps: signal(INITIAL_HUD.fps),
  };
  const publish = (snap: Partial<HudSnapshot>): void => {
    batch(() => {
      if (snap.speedMps !== undefined) s.speedMps.value = snap.speedMps;
      if (snap.altitudeM !== undefined) s.altitudeM.value = snap.altitudeM;
      if (snap.fuelFraction !== undefined) s.fuelFraction.value = snap.fuelFraction;
      if (snap.throttle !== undefined) s.throttle.value = snap.throttle;
      if (snap.gLoad !== undefined) s.gLoad.value = snap.gLoad;
      if (snap.phase !== undefined) s.phase.value = snap.phase;
      if (snap.fps !== undefined) s.fps.value = snap.fps;
    });
  };
  return { ...s, publish, reset: () => publish(INITIAL_HUD) };
}

export interface HudPublisher {
  /** Publishes `build()` if at least 1/hz s passed since the last publish. Returns true if published. */
  maybePublish(nowMs: number, build: () => Partial<HudSnapshot>): boolean;
  /** Publishes immediately (e.g. on crash / reset) and restarts the interval. */
  publishNow(snapshot: Partial<HudSnapshot>, nowMs?: number): void;
}

export function createHudPublisher(store: HudStore, hz: number = HUD_PUBLISH_HZ): HudPublisher {
  const intervalMs = MS_PER_S / hz;
  let lastMs = Number.NEGATIVE_INFINITY;
  return {
    maybePublish(nowMs, build) {
      if (nowMs - lastMs < intervalMs) return false;
      lastMs = nowMs;
      store.publish(build());
      return true;
    },
    publishNow(snapshot, nowMs) {
      if (nowMs !== undefined) lastMs = nowMs;
      store.publish(snapshot);
    },
  };
}
