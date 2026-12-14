/** One cache per Web Audio context. Spec: docs/specs/run-audio.md */
export const ROLL = { seconds: 5.3, seamS: 0.09, attackS: 0.035, releaseS: 0.012 };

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

const IGNITION: Cue = {
  durationS: 0.84,
  delaysMs: [67, 95],
  layers: [
    [0, 6900, 8, 0.55],
    [7, 2200, 18, 0.41],
    [28, 155, 105, 0.86, 8],
    [54, 810, 125, 0.65, 20],
    [108, 3650, 60, 0.28, 15],
  ],
  flecks: 6,
};

const SPLASH: Cue = {
  durationS: 1.52,
  delaysMs: [81, 117],
  layers: [
    [0, 125, 97, 1.1],
    [2, 1170, 55, 0.8],
    [50, 3800, 210, 0.43, 62],
    [174, 680, 245, 0.24, 115],
    [380, 5900, 180, 0.16, 80],
  ],
  flecks: 44,
};

function renderCue(rate: number, cue: Cue) {
  const dry = new Float32Array(Math.round(cue.durationS * rate));
  const buffer = [dry, new Float32Array(dry.length)];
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
    const startMs = 80 + 750 * random();
    burst([startMs, 1000 + 3000 * random(), 3 + 8 * random(), 0.02 + 0.055 * random()]);
    if (cue === PROP_BURST) {
      // Small high, uneven clinks leave a little space between the larger impacts.
      tone(dry, rate, startMs, 950 + 2750 * random(), 0.033, 0.075);
    }
  }

  // Keep the initial hit centred. Spread the low, diffuse echoes across the stereo field.
  buffer[1]?.set(dry);
  const sub = pole(28);
  const damping = pole(1250);
  const fade = frames(60);
  cue.delaysMs.forEach((delayMs, channel) => {
    const samples = buffer[channel];
    if (!samples) return;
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

function tone(
  samples: Float32Array,
  rate: number,
  onsetMs: number,
  hz: number,
  decayS: number,
  gain: number,
) {
  const start = Math.round((onsetMs * rate) / 1000);
  const end = Math.min(samples.length, start + Math.round(7 * decayS * rate));
  for (let i = start; i < end; i++) {
    const t = (i - start) / rate;
    const env = gain * Math.min(1, t / 0.002) * Math.exp(-t / decayS);
    const phase = 2 * Math.PI * hz * t;
    samples[i] = (samples[i] ?? 0) + env * (Math.sin(phase) + 0.24 * Math.sin(2.61 * phase));
  }
}

function renderScore(rate: number) {
  const samples = new Float32Array(Math.round(0.48 * rate));
  tone(samples, rate, 0, 784, 0.044, 0.125);
  tone(samples, rate, 90, 1175, 0.055, 0.11);
  return [samples];
}

function makeNoise(rate: number, channels: number) {
  const noiseS = 2;
  const buffer: Float32Array[] = [];
  const random = noiseSequence(0x4f804 + channels);
  for (let ch = 0; ch < channels; ch++) {
    const samples = new Float32Array(rate * noiseS);
    buffer.push(samples);
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * random() - 1;
  }
  return buffer;
}

/** An uneven bass roll with a shorter crackle on each swell. No per-frame synthesis. */
function renderRoll(rate: number) {
  const n = Math.round(rate * ROLL.seconds);
  const seam = Math.round(rate * ROLL.seamS);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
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
  return [left, right];
}

export function synthesize(rate: number) {
  return {
    noise: makeNoise(rate, 1),
    weather: makeNoise(rate, 2),
    roll: renderRoll(rate),
    crossing: renderCue(rate, CROSSING),
    impact: renderCue(rate, IMPACT),
    debris: renderCue(rate, PROP_BURST),
    ignition: renderCue(rate, IGNITION),
    water: renderCue(rate, SPLASH),
    score: renderScore(rate),
  };
}

export type Samples = ReturnType<typeof synthesize>;

export function renderSounds(ctx: AudioContext, samples = synthesize(ctx.sampleRate)) {
  function load(channels: Float32Array[]) {
    const buffer = ctx.createBuffer(channels.length, channels[0]?.length ?? 0, ctx.sampleRate);
    channels.forEach((samples, index) => buffer.getChannelData(index).set(samples));
    return buffer;
  }
  return {
    noise: load(samples.noise),
    weather: load(samples.weather),
    roll: load(samples.roll),
    crossing: load(samples.crossing),
    impact: load(samples.impact),
    debris: load(samples.debris),
    ignition: load(samples.ignition),
    water: load(samples.water),
    score: load(samples.score),
  };
}
