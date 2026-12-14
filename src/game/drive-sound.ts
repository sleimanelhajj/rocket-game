/** Two harmonics and a low pass, created only after a driving gesture. */
export function driveSound(volume: number) {
  let ctx: AudioContext | undefined;
  let nodes: ReturnType<typeof build> | undefined;
  function build(c: AudioContext) {
    const gain = c.createGain(),
      filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    gain.gain.value = 0;
    filter.connect(gain).connect(c.destination);
    const voices = [c.createOscillator(), c.createOscillator()];
    for (const [i, o] of voices.entries()) {
      o.type = i ? 'triangle' : 'sawtooth';
      o.connect(filter);
      o.start();
    }
    return { gain, filter, voices };
  }
  return {
    start() {
      if (!volume || typeof AudioContext === 'undefined') return;
      try {
        if (!ctx) {
          ctx = new AudioContext();
          nodes = build(ctx);
        }
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      } catch {
        /* Visual play is independent of audio support. */
      }
    },
    mute() {
      if (ctx && nodes) nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
    },
    update(speed: number, gas: boolean, checkpoint: boolean) {
      if (!ctx || !nodes) return;
      const t = ctx.currentTime;
      const v = Math.abs(speed);
      const f = 39 + 2 * v + 4 * (v % 10) + (gas ? 12 : 0);
      nodes.voices.forEach((o, i) => o.frequency.setTargetAtTime(f * (i ? 1.992 : 1), t, 0.12));
      nodes.filter.frequency.setTargetAtTime((gas ? 390 : 158) + v * 9, t, 0.18);
      nodes.gain.gain.setTargetAtTime((gas ? 0.067 : 0.028) * volume, t, 0.1);
      if (!checkpoint) return;
      const chime = ctx.createOscillator(),
        env = ctx.createGain();
      chime.frequency.value = 660;
      chime.frequency.setValueAtTime(990, t + 0.085);
      env.gain.value = 0.095 * volume;
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      chime.connect(env).connect(ctx.destination);
      chime.start();
      chime.stop(t + 0.5);
    },
    dispose() {
      if (ctx) void ctx.close().catch(() => {});
    },
  };
}
