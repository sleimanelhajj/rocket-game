/** Original pre-impact cue. Spec: docs/specs/approach-sound.md */
const contours = [
  (x: number) => 1.6 - 0.95 * x ** 1.45,
  (x: number) => 1.49 - 0.84 * x,
  (x: number) => 1.39 - 0.8 * x ** 0.72,
  (x: number) => 1.45 - 0.9 * (x + 0.065 * Math.sin(4 * Math.PI * x) + 0.07 * Math.sin(Math.PI * x)),
  (x: number) => 1.28 - 0.75 * x ** 2.1,
];

function whistle(ctx: BaseAudioContext, hull: number) {
  const rate = 24000;
  const buffer = ctx.createBuffer(1, rate, rate);
  const samples = buffer.getChannelData(0);
  const { sin, PI } = Math;
  let seed = 9821;
  let low = 0;
  let high = 0;
  const smoothing = [0.62, 0.74, 0.48, 0.82, 0.39][hull]!;
  // Integer cycles close both tones at the loop seam. A pair of low passes
  // isolates the airy midrange, with a tiny fade only on the noise at the seam.
  for (let i = 0; i < rate; i++) {
    const t = (2 * PI * i) / rate;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    low += 0.16 * (white - low);
    high += smoothing * (white - high);
    const air = (high - low) * Math.min(1, i / 80, (rate - i) / 80);
    const phase = 1000 * t + 1.25 * sin(7 * t) + 0.43 * sin(13 * t) + 0.14 * sin(31 * t);
    const main = sin(phase) * (0.95 + 0.05 * sin(17 * t));
    const edge = sin(2 * phase + 11 * t + 0.6 * sin(19 * t));
    // Extra voices share the whistle's phase so the whole spectrum bends together.
    // Round transient peaks before playback to leave headroom for the impact.
    let mix: number;
    switch (hull) {
      case 1: // Tomahawk, a close beating pair over a lower fifth.
        mix = 0.165 * main + 0.065 * sin(phase + 8 * t) + 0.09 * sin(phase * 0.667) + 0.12 * air;
        break;
      case 2: {
        // Khorramshahr, slow octave pulses.
        const pulse = 0.82 + 0.18 * sin(6 * t);
        mix = 0.16 * main + 0.19 * pulse * sin(phase / 2 + 0.7 * sin(12 * t)) + 0.16 * air;
        break;
      }
      case 3: {
        // Sejjil, rough rapid flutter.
        const flutter = 0.8 + 0.2 * sin(23 * t + 0.6 * sin(4 * t));
        mix =
          0.19 * main + flutter * (0.21 * sin(phase * 0.6 + 1.4 * sin(39 * t)) + 0.19 * air) + 0.065 * edge;
        break;
      }
      case 4: {
        // Sarmat, an uneven growl with a strong middle register.
        const surge = 0.86 + 0.14 * sin(5 * t + 0.85 * sin(3 * t));
        mix =
          0.2 * main +
          surge *
            (0.25 * sin(phase * 0.4 + 1.5 * sin(29 * t)) + 0.15 * sin(phase * 0.8 + 5 * t) + 0.29 * air);
        break;
      }
      default:
        samples[i] = 0.16 * main + 0.038 * edge + 0.105 * air;
        continue;
    }
    samples[i] = 0.34 * Math.tanh(mix / 0.34);
  }
  return buffer;
}

export function createApproachSound(ctx: BaseAudioContext, destination: AudioNode) {
  const buffers: AudioBuffer[] = [];
  let active: ReturnType<typeof start> | undefined;
  let disposed = false;
  function start(rate: number, hull: number) {
    const source = ctx.createBufferSource();
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    source.buffer = buffers[hull] ??= whistle(ctx, hull);
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(envelope);
    envelope.connect(destination);
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
    };
    source.start();
    return { source, gain: envelope.gain, previous: 0, hull };
  }

  function silence() {
    if (!active) return;
    const now = ctx.currentTime;
    active.gain.setTargetAtTime(0, now, 0.0015);
    active.source.stop(now + 0.012);
    active = undefined;
  }

  function update(intensity: number, vehicle = 0) {
    if (disposed) return;
    if (!Number.isFinite(intensity) || intensity <= 0) return silence();
    const x = Math.min(1, intensity);
    const hull = Number.isInteger(vehicle) && vehicle >= 0 && vehicle < contours.length ? vehicle : 0;
    if (active && active.hull !== hull) silence();
    if (active?.previous === x) return;
    const rate = contours[hull]!(x);
    active ??= start(rate, hull);
    active.previous = x;
    const now = ctx.currentTime;
    active.source.playbackRate.setTargetAtTime(rate, now, 0.033);
    active.gain.setTargetAtTime(x ** (0.8 - 0.07 * hull), now, 0.024);
  }

  function dispose() {
    silence();
    buffers.length = 0;
    disposed = true;
  }
  return { update, silence, dispose };
}
