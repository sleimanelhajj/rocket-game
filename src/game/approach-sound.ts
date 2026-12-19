/** Original pre-impact cue. Spec: docs/specs/approach-sound.md */
function whistle(ctx: BaseAudioContext) {
  const rate = 24000;
  const buffer = ctx.createBuffer(1, rate, rate);
  const samples = buffer.getChannelData(0);
  const { sin, PI } = Math;
  let seed = 9821;
  let low = 0;
  let high = 0;
  // Integer cycles close both tones at the loop seam. A pair of low passes
  // isolates the airy midrange, with a tiny fade only on the noise at the seam.
  for (let i = 0; i < rate; i++) {
    const t = (2 * PI * i) / rate;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    low += 0.16 * (white - low);
    high += 0.62 * (white - high);
    const air = (high - low) * Math.min(1, i / 80, (rate - i) / 80);
    const phase = 1000 * t + 1.25 * sin(7 * t) + 0.43 * sin(13 * t) + 0.14 * sin(31 * t);
    const main = sin(phase) * (0.95 + 0.05 * sin(17 * t));
    const edge = sin(2 * phase + 11 * t + 0.6 * sin(19 * t));
    samples[i] = 0.16 * main + 0.038 * edge + 0.105 * air;
  }
  return buffer;
}

export function createApproachSound(ctx: BaseAudioContext, destination: AudioNode) {
  let buffer: AudioBuffer | undefined;
  let active: ReturnType<typeof start> | undefined;
  let disposed = false;
  function start(rate: number) {
    const source = ctx.createBufferSource();
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    source.buffer = buffer ??= whistle(ctx);
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(envelope);
    envelope.connect(destination);
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
    };
    source.start();
    return { source, gain: envelope.gain, previous: 0 };
  }

  function silence() {
    if (!active) return;
    const now = ctx.currentTime;
    active.gain.setTargetAtTime(0, now, 0.0015);
    active.source.stop(now + 0.012);
    active = undefined;
  }

  function update(intensity: number) {
    if (disposed) return;
    if (!Number.isFinite(intensity) || intensity <= 0) return silence();
    const x = Math.min(1, intensity);
    if (active?.previous === x) return;
    const rate = 1.6 - 0.95 * x ** 1.45;
    active ??= start(rate);
    active.previous = x;
    const now = ctx.currentTime;
    active.source.playbackRate.setTargetAtTime(rate, now, 0.033);
    active.gain.setTargetAtTime(x ** 0.8, now, 0.024);
  }

  function dispose() {
    silence();
    buffer = undefined;
    disposed = true;
  }
  return { update, silence, dispose };
}
