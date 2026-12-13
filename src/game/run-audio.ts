/** Original Web Audio cues for Distance Run. Spec: docs/specs/run-audio.md */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import type { ArcRun } from '@/sim/arc-run';
import type { UiStore } from './stores';

const ENGINE = { noiseS: 2, rumbleHz: 110, bass: 1.35, hiss: 0.35, lowHz: 350, highHz: 1850, smoothS: 0.04 };
const ROLL = { seconds: 5.3, seamS: 0.09, attackS: 0.035, releaseS: 0.012 };
const GESTURES = ['pointerdown', 'pointerup', 'keydown'] as const;
type SoundFrame = Pick<ArcRun, 'engineOn' | 'throttle' | 'phase' | 'cause' | 'crossedMach'>;

type Burst = readonly [onsetMs: number, cutoffHz: number, decayMs: number, gain: number, attackMs?: number];
type Cue = {
  durationS: number;
  delaysMs: readonly [left: number, right: number];
  layers: readonly Burst[];
  flecks: number;
};

const CROSSING: Cue = {
  durationS: 1.15,
  delaysMs: [57, 73],
  layers: [
    [0, 5400, 9, 0.82],
    [0, 480, 27, 0.95],
    [0, 95, 60, 1],
    [95, 4200, 12, 0.65],
    [95, 380, 36, 0.86],
    [95, 105, 74, 0.85],
    [110, 170, 210, 0.34],
  ],
  flecks: 0,
};
const PROP_BURST: Cue = {
  durationS: 1.15,
  delaysMs: [72, 103],
  layers: [
    [0, 4200, 14, 0.7],
    [0, 380, 46, 0.85],
    [14, 82, 150, 1.15],
    [71, 890, 35, 0.32],
    [138, 161, 137, 0.32, 12],
    [355, 235, 96, 0.18, 16],
  ],
  flecks: 18,
};
const IMPACT: Cue = {
  durationS: 2.35,
  delaysMs: [113, 151],
  layers: [
    [0, 5600, 12, 0.78],
    [0, 640, 67, 1.1],
    [0, 95, 175, 1.4],
    [36, 220, 160, 0.52],
    [110, 105, 435, 0.32],
    [249, 165, 130, 0.32, 20],
    [490, 105, 120, 0.18, 20],
    [861, 86, 155, 0.12, 20],
    [1334, 62, 200, 0.06, 20],
  ],
  flecks: 12,
};

function noiseSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Render once on activation. Playback only needs a single buffer source per event. */
function renderCue(ctx: AudioContext, cue: Cue) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.round(cue.durationS * rate), rate);
  const dry = buffer.getChannelData(0);
  const frames = (ms: number) => Math.round((rate * ms) / 1000);
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const random = noiseSequence(0x813f3d);

  function burst([onsetMs, cutoffHz, decayMs, gain, attackMs = 0.7]: Burst) {
    const cutoff = pole(cutoffHz);
    const decay = Math.exp(-1000 / (rate * decayMs));
    const start = frames(onsetMs);
    const end = Math.min(dry.length, start + frames(7 * decayMs));
    const attack = frames(attackMs);
    // Compensate for the energy removed by the low-pass so the rumble stays audible.
    let amplitude = gain * Math.sqrt((2 - cutoff) / cutoff);
    let filtered = 0;
    for (let i = start; i < end; i++) {
      filtered += cutoff * (2 * random() - 1 - filtered);
      dry[i] = dry[i]! + filtered * amplitude * Math.min(1, (i - start) / attack);
      amplitude *= decay;
    }
  }
  cue.layers.forEach(burst);
  for (let i = 0; i < cue.flecks; i++) {
    burst([80 + 750 * random(), 1000 + 3000 * random(), 3 + 8 * random(), 0.02 + 0.055 * random()]);
  }

  // Keep the initial hit centred. Spread the low, diffuse echoes across the stereo field.
  buffer.getChannelData(1).set(dry);
  const sub = pole(28);
  const damping = pole(1250);
  const fade = frames(60);
  cue.delaysMs.forEach((delayMs, channel) => {
    const samples = buffer.getChannelData(channel);
    const delay = frames(delayMs);
    let reflection = 0;
    let subBass = 0;
    for (let i = 0; i < samples.length; i++) {
      if (i >= delay) reflection += damping * (samples[i - delay]! - reflection);
      const sample = samples[i]! + 0.25 * reflection;
      subBass += sub * (sample - subBass);
      const tail = Math.min(1, (samples.length - 1 - i) / fade);
      samples[i] = Math.tanh(sample - subBass) * tail;
    }
  });
  return buffer;
}

/** Allow concurrent cues without clipping. Keep the linear master volume after the ceiling. */
function mixBus(ctx: AudioContext, output: GainNode) {
  const input = ctx.createGain();
  const headroom = 4;
  input.gain.value = 1 / headroom;
  const limiter = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = ((2 * i) / (curve.length - 1) - 1) * headroom;
    const excess = Math.abs(x) - 0.7;
    curve[i] = excess <= 0 ? x : Math.sign(x) * (0.7 + 0.24 * Math.tanh(excess / 0.24));
  }
  limiter.curve = curve;
  input.connect(limiter);
  limiter.connect(output);
  return input;
}

function makeNoise(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * ENGINE.noiseS, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
  return buffer;
}

/** An uneven bass roll with a shorter crackle on each swell. No per-frame synthesis. */
function renderRoll(ctx: AudioContext) {
  const rate = ctx.sampleRate;
  const n = Math.round(rate * ROLL.seconds);
  const seam = Math.round(rate * ROLL.seamS);
  const buffer = ctx.createBuffer(2, n, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const random = noiseSequence(0x4f393);
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const bass = pole(92);
  const sub = pole(28);
  const grit = pole(1050);
  const attack = pole(16);
  const decay = pole(1.7);
  const scale = Math.sqrt(rate / 48000);
  let low = 0,
    body = 0,
    floor = 0,
    edge = 0;
  let swell = 0,
    target = 0,
    next = 0;
  for (let i = 0; i < n + seam; i++) {
    if (i === next) {
      target = 0.3 + random() * 0.7;
      next += Math.round(rate * (0.075 + 0.32 * random()));
    }
    swell += attack * (target - swell);
    target -= decay * target;
    const noise = 2 * random() - 1;
    low += bass * (noise - low);
    body += bass * (low - body);
    floor += sub * (body - floor);
    edge += grit * (noise - edge);
    const roll = (body - floor) * (8 + 21 * swell);
    const crackle = (edge - low) * (0.25 + 1.8 * swell * swell);
    const sample = 0.68 * Math.tanh(scale * (roll + crackle));
    if (i < n) left[i] = sample;
    else {
      // Continue past the loop point and fade back into the start of the recording.
      const j = i - n;
      const t = j / seam;
      left[j] = sample + (left[j]! - sample) * t * t * (3 - 2 * t);
    }
  }
  const delay = Math.round(rate * 0.017);
  for (let i = 0; i < n; i++) right[i] = 0.99 * left[i]! + 0.12 * left[(n + i - delay) % n]!;
  return buffer;
}

/** Split one loop into a low rumble and brighter air noise, with one shared power envelope. */
function engineVoice(ctx: AudioContext, source: AudioBufferSourceNode, output: GainNode) {
  const power = ctx.createGain();
  power.gain.value = 0;
  power.connect(output);
  function layer(cutoffHz: number, level: number) {
    const filter = ctx.createBiquadFilter();
    filter.frequency.value = cutoffHz;
    const mix = ctx.createGain();
    mix.gain.value = level;
    source.connect(filter);
    filter.connect(mix);
    mix.connect(power);
    return filter.frequency;
  }
  layer(ENGINE.rumbleHz, ENGINE.bass);
  const brightness = layer(ENGINE.lowHz, ENGINE.hiss);
  let previous = 0;
  return (throttle: number) => {
    if (throttle === previous) return;
    previous = throttle;
    const cutoff = ENGINE.lowHz + (ENGINE.highHz - ENGINE.lowHz) * throttle;
    brightness.setTargetAtTime(cutoff, ctx.currentTime, ENGINE.smoothS);
    power.gain.setTargetAtTime(Math.sqrt(throttle), ctx.currentTime, ENGINE.smoothS);
  };
}

/** Two independently filtered beds share the existing noise buffer and master bus. */
function outdoorMix(ctx: AudioContext, noise: AudioBuffer, output: AudioNode) {
  function layer(type: BiquadFilterType, hz: number) {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain);
    gain.connect(output);
    let voice: AudioBufferSourceNode | undefined;
    let previous = 0;
    return {
      level(amount: number) {
        if (!voice && amount > 0) {
          voice = ctx.createBufferSource();
          voice.buffer = noise;
          voice.loop = true;
          voice.connect(filter);
          voice.start();
        }
        if (amount === previous) return;
        previous = amount;
        gain.gain.setTargetAtTime(amount, ctx.currentTime, 0.24);
      },
      stop() {
        voice?.stop();
        voice = undefined;
        previous = 0;
        gain.gain.cancelScheduledValues?.(ctx.currentTime);
        gain.gain.value = 0;
      },
    };
  }
  const wind = layer('lowpass', 460);
  const rain = layer('bandpass', 3400);
  return {
    update(speed: number, wet: number) {
      wind.level(0.08 + 0.36 * Math.min(1, speed / 340));
      rain.level(wet * 0.13);
    },
    stop() {
      wind.stop();
      rain.stop();
    },
  };
}

function createMixer(ctx: AudioContext) {
  const output = ctx.createGain();
  output.connect(ctx.destination);
  const mix = mixBus(ctx, output);
  const noise = makeNoise(ctx);
  const roll = renderRoll(ctx);
  const crossing = renderCue(ctx, CROSSING);
  const impact = renderCue(ctx, IMPACT);
  const propBurst = renderCue(ctx, PROP_BURST);
  const playing = new Set<AudioBufferSourceNode>();
  let voice: ReturnType<typeof engineVoice> | undefined;
  let rollGain: GainNode | undefined;
  let rollLevel = 0;
  let outdoors: ReturnType<typeof outdoorMix> | undefined;

  function start(buffer: AudioBuffer, destination = mix) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = buffer === noise || buffer === roll;
    if (buffer === noise) voice = engineVoice(ctx, source, mix);
    else source.connect(destination);
    playing.add(source);
    source.onended = () => playing.delete(source);
    source.start();
  }

  return {
    ctx,
    output,
    environment(speed: number, wet: number) {
      outdoors ??= outdoorMix(ctx, noise, mix);
      outdoors.update(speed, wet);
    },
    stopEnvironment() {
      outdoors?.stop();
    },
    engine(throttle: number) {
      if (!voice && throttle > 0) start(noise);
      voice?.(throttle);
      const level = Math.max(0, 2 * throttle - 1) ** 2;
      if (level === rollLevel) return;
      if (!rollGain) {
        rollGain = ctx.createGain();
        rollGain.gain.value = 0;
        rollGain.connect(mix);
        start(roll, rollGain);
      }
      const time = level > rollLevel ? ROLL.attackS : ROLL.releaseS;
      rollGain.gain.setTargetAtTime(level, ctx.currentTime, time);
      rollLevel = level;
    },
    impact: () => start(impact),
    propBurst: () => start(propBurst),
    crossing: () => start(crossing),
    silence() {
      outdoors?.stop();
      for (const node of playing) node.stop();
      playing.clear();
      voice = undefined;
      rollGain?.disconnect();
      rollGain = undefined;
      rollLevel = 0;
    },
  };
}

export function createRunAudio(
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  ambient: () => boolean = () => false,
) {
  let mixer: ReturnType<typeof createMixer> | undefined;
  let runId = ui.runId.peek();
  let crossed = false;
  let crashed = false;
  let audible = false;

  function sync() {
    const next = ui.runId.value;
    const volume = settings.value.masterVolume;
    const enabled = ambient();
    audible =
      (ui.distanceMode.value || enabled) && ui.screen.value === 'flight' && !document.hidden && volume > 0;
    if (!enabled) mixer?.stopEnvironment();
    if (!audible || next !== runId) mixer?.silence();
    if (next !== runId) {
      runId = next;
      crossed = false;
      crashed = false;
    }
    if (mixer) mixer.output.gain.value = volume;
  }

  function activate() {
    if (
      (!ui.distanceMode.peek() && !(ambient() && ui.screen.peek() === 'flight')) ||
      document.hidden ||
      !settings.peek().masterVolume
    )
      return;
    if (!mixer) {
      if (typeof AudioContext === 'undefined') return;
      let ctx: AudioContext | undefined;
      try {
        ctx = new AudioContext();
        mixer = createMixer(ctx);
      } catch {
        // Browser policy or a missing audio device must never block the game.
        if (ctx) void ctx.close().catch(() => undefined);
        return;
      }
      sync();
    }
    if (mixer.ctx.state !== 'running') void mixer.ctx.resume().catch(() => undefined);
  }

  const stop = effect(sync);
  // On a first sandbox toggle the preference takes effect after pointerup.
  window.addEventListener('click', activate);
  for (const gesture of GESTURES) window.addEventListener(gesture, activate, true);
  document.addEventListener('visibilitychange', sync);
  return {
    environment(speed: number, wet: number) {
      if (audible && ambient() && mixer?.ctx.state === 'running') mixer.environment(speed, wet);
    },
    propBurst() {
      if (ui.distanceMode.peek() && audible && mixer?.ctx.state === 'running') mixer.propBurst();
    },
    update(run: SoundFrame) {
      const output = audible && mixer?.ctx.state === 'running' ? mixer : undefined;
      output?.engine(run.engineOn ? run.throttle : 0);
      if (run.crossedMach && !crossed) {
        crossed = true;
        if (run.cause !== 'shockwave') output?.crossing();
      }
      if (run.phase === 'crashed' && !crashed) {
        crashed = true;
        if (run.cause !== 'outOfBounds') output?.impact();
      }
    },
    dispose() {
      stop();
      window.removeEventListener('click', activate);
      for (const gesture of GESTURES) window.removeEventListener(gesture, activate, true);
      document.removeEventListener('visibilitychange', sync);
      mixer?.silence();
      if (mixer) void mixer.ctx.close().catch(() => undefined);
      mixer = undefined;
    },
  };
}
