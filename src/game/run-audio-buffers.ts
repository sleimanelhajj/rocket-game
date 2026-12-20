/** One cache per Web Audio context. Spec: docs/specs/run-audio.md */
import { BLASTS, type Cue } from './run-audio-blasts';
export const ROLL = { seconds: 5.3, seamS: 0.09, attackS: 0.035, releaseS: 0.012 };

function renderScan(rate: number) {
  const pulse = new Float32Array(Math.round(rate * 0.24));
  for (let i = 0; i < pulse.length; i++) {
    const t = (i / rate) % 0.12;
    const envelope = Math.sin(Math.PI * Math.min(1, t / 0.08)) ** 2;
    pulse[i] = 0.11 * envelope * Math.sin(2 * Math.PI * (920 * t + 1350 * t * t));
  }
  return [pulse];
}

// A close pass loses its bright edge first, leaving a softer low wash.
const EVADED: Cue = {
  durationS: 0.48,
  delaysMs: [32, 51],
  layers: [
    [0, 5300, 46, 0.21, 38],
    [22, 1900, 85, 0.16, 50],
    [56, 430, 115, 0.13, 70],
  ],
  flecks: 0,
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
// Structural cracks give way to successive slab impacts, then smaller rubble.
const COLLAPSE: Cue = {
  durationS: 2.1,
  delaysMs: [83, 127],
  layers: [
    [62, 2150, 26, 0.28],
    [108, 650, 65, 0.23],
    [143, 113, 230, 0.32, 55],
    [263, 1870, 37, 0.21],
    [322, 240, 130, 0.38, 12],
    [487, 86, 210, 0.53, 16],
    [516, 920, 93, 0.26, 7],
    [689, 310, 89, 0.29],
    [820, 126, 184, 0.36, 11],
    [853, 1460, 54, 0.18],
    [1037, 260, 120, 0.23, 6],
    [1192, 87, 135, 0.15, 8],
    [1331, 450, 62, 0.085],
    [1538, 291, 48, 0.065],
  ],
  flecks: 62,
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
  const random = noiseSequence(cue.seed ?? 0x813f3d);

  function burst([onsetMs, cutoffHz, decayMs, gain, attackMs = 0.7]: Cue['layers'][number]) {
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
    if (cue === COLLAPSE) {
      const scatter = random();
      burst([
        180 + 1510 * scatter,
        390 + 2450 * random(),
        5 + 23 * random(),
        (0.035 + 0.12 * random()) * (1 - 0.82 * scatter),
      ]);
      continue;
    }
    const startMs = 80 + 750 * random();
    burst([startMs, 1000 + 3000 * random(), 3 + 8 * random(), 0.02 + 0.055 * random()]);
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

// Match the attack, body and distant roll separately. One stereo gain per
// region preserves the centred attack and the timing of the reflections.
function renderBlast(rate: number, cue: Cue, rank: number) {
  const channels = renderCue(rate, cue);
  const split = Math.round(0.25 * rate);
  function trim(from: number, to: number, top: number, stepDb: number) {
    let sum = 0;
    for (const data of channels) for (let i = from; i < to; i++) sum += data[i]! ** 2;
    const rms = Math.sqrt(sum / (channels.length * (to - from)));
    return (top * 10 ** (((rank - 14) * stepDb) / 20)) / rms;
  }
  const attack = trim(0, split, 0.75, 1.55);
  const body = trim(split, rate, 0.55, 2.35);
  const roll = trim(rate, Math.round(1.9 * rate), 0.28, 4.0);
  const ramp = Math.round(0.025 * rate);
  for (const data of channels) {
    for (let i = 0; i < data.length; i++) {
      const a = Math.min(1, Math.max(0, (i - split + ramp) / (2 * ramp)));
      const b = Math.min(1, Math.max(0, (i - rate + ramp) / (2 * ramp)));
      const x = data[i]! * (attack + a * (body - attack) + b * (roll - body));
      data[i] = Math.abs(x) <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((Math.abs(x) - 0.8) * 5));
    }
  }
  if (rank >= 6) {
    // Reuse the stereo reflections, with a soft seam and no repeated attack.
    for (const [channel, dry] of channels.entries()) {
      const extended = new Float32Array(dry.length + rate * 2);
      extended.set(dry);
      for (let i = 0; i < rate * 2; i++) {
        const t = i / rate;
        const envelope = Math.min(1, t * 14, (2 - t) * 10);
        const echo = dry[Math.floor(rate * (0.8 + t * 0.66))]!;
        extended[dry.length + i] = echo * envelope * (0.22 + rank * 0.013);
      }
      channels[channel] = extended;
    }
  }
  return channels;
}

/** Integer cycles per second keep blade harmonics continuous around the loop. */
function renderMotors(rate: number) {
  const quad = new Float32Array(rate);
  const prop = new Float32Array(rate);
  const jet = new Float32Array(rate);
  const random = noiseSequence(0x516d);
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const low = pole(180);
  const high = pole(3200);
  let body = 0,
    air = 0;
  const sin = Math.sin;
  for (let i = 0; i < rate; i++) {
    const t = (2 * Math.PI * i) / rate;
    const noise = 2 * random() - 1;
    body += low * (noise - body);
    air += high * (noise - air);
    const seam = Math.min(1, i / (0.008 * rate), (rate - i) / (0.008 * rate));
    const blades = 440 * t + 0.5 * sin(7 * t);
    quad[i] =
      0.045 * (sin(blades) + sin(447 * t) + sin(871 * t) + sin(884 * t)) +
      0.12 * air * seam * (1 + 0.5 * sin(blades));
    const rotor = 53 * t + 0.18 * sin(4 * t);
    prop[i] =
      0.12 * sin(rotor) +
      0.09 * sin(2 * rotor) +
      0.05 * sin(4 * rotor) +
      0.18 * air * seam * (1 + 0.8 * sin(2 * rotor));
    jet[i] =
      (0.95 * body + 0.24 * air) * seam + 0.035 * sin(1140 * t + 0.4 * sin(5 * t)) + 0.016 * sin(2282 * t);
  }
  return [[quad], [prop], [jet]];
}

export function synthesize(rate: number) {
  return {
    motors: renderMotors(rate),
    noise: makeNoise(rate, 1),
    weather: makeNoise(rate, 2),
    roll: renderRoll(rate),
    crossing: renderCue(rate, CROSSING),
    scan: renderScan(rate),
    evaded: renderCue(rate, EVADED),
    blasts: BLASTS.map(
      ([base, mid, full], i) =>
        [
          renderBlast(rate, base, i * 3),
          renderBlast(rate, mid, i * 3 + 1),
          renderBlast(rate, full, i * 3 + 2),
        ] as const,
    ),
    debris: renderCue(rate, PROP_BURST),
    ignition: renderCue(rate, IGNITION),
    water: renderCue(rate, SPLASH),
    collapse: renderCue(rate, COLLAPSE),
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
    motors: samples.motors.map(load),
    noise: load(samples.noise),
    weather: load(samples.weather),
    roll: load(samples.roll),
    crossing: load(samples.crossing),
    scan: load(samples.scan),
    evaded: load(samples.evaded),
    blasts: samples.blasts.map(([base, mid, full]) => [load(base), load(mid), load(full)] as const),
    debris: load(samples.debris),
    ignition: load(samples.ignition),
    water: load(samples.water),
    collapse: load(samples.collapse),
  };
}
