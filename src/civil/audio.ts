import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import type { Study } from './study';
import { CUTOFF_S, DROGUE_S, FLIGHT_SECONDS } from './profile';

// Generated sound for the outside camera. The thin upper atmosphere is intentionally quiet.
export function studySound(study: Study, settings: ReadonlySignal<Settings>) {
  let ctx: AudioContext | undefined, gain: GainNode | undefined, filter: BiquadFilterNode | undefined;
  const sync = () => {
    const t = study.time.value;
    const s = settings.value;
    const active = study.running.value && !document.hidden;
    if (!ctx || !gain || !filter) return;
    const engine = t < CUTOFF_S ? Math.exp(-t * 0.027) * s.effectsVolume : 0;
    const wind = t > DROGUE_S && t < FLIGHT_SECONDS ? 0.24 * s.ambienceVolume : 0;
    const level = (engine + wind) * s.masterVolume;
    gain.gain.setTargetAtTime(active ? level : 0, ctx.currentTime, 0.06);
    filter.frequency.setTargetAtTime(engine ? 640 + 88 * Math.cos(t * 4.1) : 310, ctx.currentTime, 0.05);
  };
  function activate() {
    if (!study.running.peek() || !settings.peek().masterVolume || typeof AudioContext === 'undefined') return;
    try {
      if (!ctx) {
        ctx = new AudioContext();
        const buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        gain = ctx.createGain();
        gain.gain.value = 0;
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start();
        sync();
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    } catch {
      /* Playback survives unavailable or restricted audio. */
    }
  }
  const stop = effect(sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('click', activate);
  window.addEventListener('keydown', activate);
  return () => {
    stop();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('click', activate);
    window.removeEventListener('keydown', activate);
    if (ctx) void ctx.close().catch(() => undefined);
  };
}
