/** Original Web Audio cues for both flight modes. Spec: docs/specs/run-audio.md */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Camera } from 'three';
import { courseBurstFor } from '@/config/effects';
import type { Settings } from '@/config/settings-defaults';
import type { ArcRun } from '@/sim/arc-run';
import type { UiStore } from './stores';
import type { Point } from './run-audio-stage';
import { createMixer } from './run-audio-mixer';
import type { Samples } from './run-audio-buffers';

function warmup(enabled: boolean) {
  const rate = 48_000;
  let samples: Samples | undefined;
  let worker: Worker | undefined;
  function stop() {
    worker?.terminate();
    worker = undefined;
    samples = undefined;
  }
  if (enabled && typeof Worker !== 'undefined' && typeof AudioContext !== 'undefined') {
    try {
      worker = new Worker(new URL('./run-audio.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Samples>) => {
        stop();
        samples = data;
      };
      worker.onerror = (e) => {
        e.preventDefault();
        stop();
      };
      worker.onmessageerror = stop;
      worker.postMessage(rate);
    } catch {
      stop();
    }
  }
  return {
    stop,
    take(sampleRate: number) {
      const prepared = sampleRate === rate ? samples : undefined;
      stop();
      return prepared;
    },
  };
}

const GESTURES = ['pointerdown', 'pointerup', 'keydown'] as const;
type SoundFrame = Pick<ArcRun, 'engineOn' | 'throttle' | 'phase' | 'cause' | 'crossedMach'> &
  Partial<Pick<ArcRun, 'position' | 'hit'>>;
const ORIGIN = { x: 0, y: 0, z: 0 };

export function createRunAudio(
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  ambient: () => boolean = () => false,
) {
  let mixer: ReturnType<typeof createMixer> | undefined;
  const prepared = warmup(settings.peek().masterVolume > 0);
  let runId = ui.runId.peek();
  let crossed = false;
  let crashed = false;
  let launched = false;
  let burst = false;
  let masonry = false;
  let rings = 0;
  let audible = false;
  const output = () => (audible && mixer?.ctx.state === 'running' ? mixer : undefined);
  const effects = () => (settings.peek().effectsVolume > 0 ? output() : undefined);
  const variation = () => 1 + 0.015 * (((runId * 3) % 5) - 2);

  function sync() {
    const next = ui.runId.value;
    const { masterVolume, effectsVolume, ambienceVolume } = settings.value;
    const weather = ambient() ? ambienceVolume : 0;
    audible = ui.screen.value === 'flight' && !document.hidden && masterVolume > 0;
    if (!audible || next !== runId) mixer?.silence();
    if (next !== runId) {
      runId = next;
      crossed = crashed = launched = burst = masonry = false;
      rings = 0;
    }
    mixer?.levels(masterVolume, effectsVolume, weather);
  }

  function stateChange() {
    if (mixer?.ctx.state !== 'running') mixer?.silence();
  }

  function activate() {
    const screen = ui.screen.peek();
    const s = settings.peek();
    if (
      (screen !== 'flight' && screen !== 'garage') ||
      document.hidden ||
      !s.masterVolume ||
      (!s.effectsVolume && !(ambient() && s.ambienceVolume))
    )
      return;
    if (!mixer) {
      if (typeof AudioContext === 'undefined') return;
      let ctx: AudioContext | undefined;
      try {
        ctx = new AudioContext();
        mixer = createMixer(ctx, prepared.take(ctx.sampleRate));
        ctx.addEventListener('statechange', stateChange);
      } catch {
        // Browser policy or a missing audio device must never block the game.
        if (ctx) void ctx.close().catch(() => undefined);
        mixer = undefined;
        return;
      }
      sync();
    }
    if (mixer.ctx.state !== 'running') void mixer.ctx.resume().catch(() => undefined);
  }

  function impact(p: Point, cause: SoundFrame['cause']) {
    if (crashed) return;
    crashed = true;
    if (cause !== 'outOfBounds') effects()?.impact(p, cause === 'water', variation());
    else effects()?.engine(0);
  }

  const stop = effect(sync);
  // A click can enter a new mode or turn on the environmental channel after pointerup.
  window.addEventListener('click', activate);
  for (const gesture of GESTURES) window.addEventListener(gesture, activate, true);
  document.addEventListener('visibilitychange', sync);
  return {
    environment(speed: number, wet: number) {
      if (ambient() && settings.peek().ambienceVolume > 0) output()?.environment(speed, wet);
    },
    scene(camera: Camera, p: Point, speedMps: number) {
      effects()?.scene(camera, p, crashed ? 0 : speedMps);
    },
    launch(p: Point) {
      if (launched || crashed) return;
      launched = true;
      effects()?.launch(p, variation());
    },
    engine(power: number) {
      effects()?.engine(crashed ? 0 : power);
    },
    impact,
    propBurst() {
      if (burst || !crashed || !ui.distanceMode.peek()) return;
      burst = true;
      effects()?.propBurst(masonry);
    },
    update(run: SoundFrame, ringCount = 0) {
      const fx = effects();
      fx?.engine(run.engineOn ? run.throttle : 0);
      if (run.crossedMach && !crossed) {
        crossed = true;
        if (run.cause !== 'shockwave') fx?.crossing();
      }
      if (ringCount > rings) {
        rings = ringCount;
        fx?.score(1 + 0.08 * Math.min(3, rings - 1));
      }
      if (run.phase === 'crashed' && !crashed) {
        impact(run.position ?? ORIGIN, run.cause);
        if (run.hit) {
          masonry = !!courseBurstFor(run.hit.model).masonry;
          fx?.score(1.33);
        }
      }
    },
    dispose() {
      prepared.stop();
      stop();
      window.removeEventListener('click', activate);
      for (const gesture of GESTURES) window.removeEventListener(gesture, activate, true);
      document.removeEventListener('visibilitychange', sync);
      mixer?.ctx.removeEventListener('statechange', stateChange);
      mixer?.silence();
      if (mixer) void mixer.ctx.close().catch(() => undefined);
      mixer = undefined;
    },
  };
}
