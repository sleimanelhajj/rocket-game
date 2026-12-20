/** Original Web Audio cues for both flight modes. Spec: docs/specs/run-audio.md */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Camera } from 'three';
import { courseBurstFor } from '@/config/effects';
import { VEHICLES, vehiclesFor } from '@/config/career';
import { droneAirframe } from '@/config/drone-airframes';
import type { Settings } from '@/config/settings-defaults';
import type { ArcRun } from '@/sim/arc-run';
import type { DefencePhase } from '@/sim/base-defence';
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
  Partial<Pick<ArcRun, 'position' | 'hit' | 'levels' | 'vehicle' | 'drone' | 'ageS' | 'wonFinale'>> & {
    defence?: { phase: DefencePhase };
  };
const ORIGIN = { x: 0, y: 0, z: 0 };

// The final two drones share the fifth rocket's sounds. See docs/specs/drone-sound.md.
const soundIndex = (vehicle = 0) => Math.min(vehicle, VEHICLES.length - 1);

export function createRunAudio(
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  ambient: () => boolean = () => false,
  muted?: ReadonlySignal<boolean>,
  playingReplay: () => boolean = () => false,
) {
  let mixer: ReturnType<typeof createMixer> | undefined;
  const prepared = warmup(settings.peek().masterVolume > 0);
  let runId = ui.runId.peek();
  let crossed = false;
  let defence: DefencePhase = 'idle';
  let crashed = false;
  let launched = false;
  let burst = false;
  let masonry = false;
  let collapsed = false;
  let audible = false;
  let replayAudible = false;
  let replayBurst: { masonry: boolean; collapse: boolean } | undefined;
  const output = () => (audible && mixer?.ctx.state === 'running' ? mixer : undefined);
  const effects = () => (settings.peek().effectsVolume > 0 ? output() : undefined);
  const replayEffects = () =>
    replayAudible && mixer?.ctx.state === 'running' && settings.peek().effectsVolume > 0 ? mixer : undefined;
  const variation = () => 1 + 0.015 * (((runId * 3) % 5) - 2);

  function sync() {
    const next = ui.runId.value;
    const { masterVolume, effectsVolume, ambienceVolume } = settings.value;
    const weather = ambient() ? ambienceVolume : 0;
    const blocked = muted?.value;
    const screen = ui.screen.value;
    const enabled = !blocked && !document.hidden && masterVolume > 0;
    const wasReplay = replayAudible;
    audible = enabled && screen === 'flight';
    replayAudible = enabled && screen === 'crashed' && playingReplay();
    if (!replayAudible || !effectsVolume || next !== runId) replayBurst = undefined;
    if ((!audible && !replayAudible) || replayAudible !== wasReplay || next !== runId)
      mixer?.silence(enabled && screen === 'crashed' && !wasReplay && !replayAudible && next === runId);
    if (next !== runId) {
      runId = next;
      defence = 'idle';
      crossed = crashed = launched = burst = masonry = collapsed = false;
    }
    mixer?.levels(blocked ? 0 : masterVolume, effectsVolume, weather);
  }

  function stateChange() {
    if (mixer?.ctx.state !== 'running') {
      replayBurst = undefined;
      mixer?.silence();
    }
  }

  function activate() {
    const screen = ui.screen.peek();
    const s = settings.peek();
    if (
      (screen !== 'flight' && screen !== 'garage' && !(screen === 'crashed' && playingReplay())) ||
      document.hidden ||
      muted?.peek() ||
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

  function impact(fx: ReturnType<typeof createMixer>, frame: SoundFrame, practice: boolean) {
    const { position, cause, levels, vehicle = 0, wonFinale } = frame;
    const fleet = vehiclesFor(frame);
    const floor = fleet[vehicle - 1]?.cap ?? 0;
    const cap = fleet[vehicle]?.cap ?? fleet[0].cap;
    const progress = (level: number) => Math.min(1, Math.max(0, (level - floor) / (cap - floor)));
    const size = levels ? 0.6 * progress(levels.warhead) + 0.4 * progress(levels.radius) : 0;
    if (wonFinale && !practice) {
      fx.impact(position ?? ORIGIN, false, variation(), 1, VEHICLES.length - 1, true);
    } else if (cause !== 'outOfBounds')
      fx.impact(position ?? ORIGIN, cause === 'water', variation(), size, soundIndex(vehicle));
    else fx.engine(0);
  }

  function collapse() {
    if (!crashed || collapsed) return;
    collapsed = true;
    effects()?.collapse(variation());
  }

  const stop = effect(sync);
  // A click can begin a run or turn on the environmental channel after pointerup.
  window.addEventListener('click', activate);
  for (const gesture of GESTURES) window.addEventListener(gesture, activate, true);
  document.addEventListener('visibilitychange', sync);
  return {
    endFilm() {
      mixer?.endFilm();
    },
    environment(speed: number, wet: number) {
      if (ambient() && settings.peek().ambienceVolume > 0) output()?.environment(speed, wet);
    },
    scene(camera: Camera, p: Point, speedMps: number) {
      effects()?.scene(camera, p, crashed ? 0 : speedMps);
    },
    launch(p: Point, run?: Pick<SoundFrame, 'drone' | 'vehicle'>) {
      if (launched || crashed) return;
      launched = true;
      if (run?.drone && droneAirframe(run.vehicle ?? 0).departure !== 'rail') return;
      effects()?.launch(p, variation());
    },
    collapse,
    propBurst() {
      if (burst || !crashed) return;
      burst = true;
      effects()?.propBurst(masonry);
      if (masonry) collapse();
    },
    replayApproach(approach: number, vehicle = 0) {
      replayEffects()?.approach.update(approach, soundIndex(vehicle));
    },
    replayContact(contact: SoundFrame, buildingCollapse = false) {
      replayBurst = undefined;
      const fx = replayEffects();
      if (!fx) return;
      fx.approach.update(0, soundIndex(contact.vehicle));
      if (contact.cause === 'outOfBounds') return;
      if (contact.cause === 'water') {
        fx.replayWater(variation());
        return;
      }
      impact(fx, contact, false);
      if (buildingCollapse) fx.collapse(variation());
      if (contact.cause === 'ground' && contact.hit && !contact.wonFinale) {
        const masonry = !!courseBurstFor(contact.hit.model).masonry;
        replayBurst = { masonry, collapse: masonry && !buildingCollapse };
      }
    },
    replayScene(camera: Camera, p: Point, flash: boolean) {
      const fx = replayEffects();
      if (!fx) return;
      fx.scene(camera, p, 0);
      if (!flash || !replayBurst) return;
      fx.propBurst(replayBurst.masonry);
      if (replayBurst.collapse) fx.collapse(variation());
      replayBurst = undefined;
    },
    stopReplaySound() {
      replayBurst = undefined;
      if (replayAudible) mixer?.silence();
    },
    update(run: SoundFrame, practice = false, approach = 0) {
      const fx = effects();
      const phase = run.defence?.phase;
      if (phase && phase !== defence) {
        defence = phase;
        if (run.phase !== 'crashed' && (phase === 'scan' || phase === 'evaded')) fx?.defence(phase);
      }
      fx?.approach.update(run.phase === 'crashed' ? 0 : approach, soundIndex(run.vehicle));
      fx?.engine(run.engineOn ? run.throttle : 0, run.drone ? (run.vehicle ?? 0) : undefined, run.ageS);
      if (run.crossedMach && !crossed) {
        crossed = true;
        if (run.cause !== 'shockwave') fx?.crossing();
      }

      if (run.phase === 'crashed' && !crashed) {
        crashed = true;
        if (fx) impact(fx, run, practice);
        if (run.hit) {
          masonry = !!courseBurstFor(run.hit.model).masonry;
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
      mixer?.approach.dispose();
      if (mixer) void mixer.ctx.close().catch(() => undefined);
      mixer = undefined;
    },
  };
}
