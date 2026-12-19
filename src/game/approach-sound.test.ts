import { createApproachSound } from './approach-sound';

function setup() {
  const param = () => ({ value: 0, setTargetAtTime: vi.fn((n: number) => n) });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const createBuffer = vi.fn((_: number, length: number) => {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  });
  const createBufferSource = vi.fn(() => ({
    ...node(),
    playbackRate: param(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: undefined as undefined | (() => void),
  }));
  const createGain = vi.fn(() => ({ ...node(), gain: param() }));
  const ctx = { currentTime: 2, sampleRate: 48000, createBuffer, createBufferSource, createGain };
  const destination = node();
  const cue = createApproachSound(ctx as unknown as AudioContext, destination as unknown as AudioNode);
  return { cue, ctx, destination };
}

it('sweeps down and swells on one bounded voice', () => {
  const { cue, ctx, destination } = setup();
  cue.update(0);
  expect(ctx.createBuffer).not.toHaveBeenCalled();
  cue.update(0.2);
  cue.update(1);
  cue.update(3);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(1);
  const source = ctx.createBufferSource.mock.results[0]!.value;
  const out = ctx.createGain.mock.results[0]!.value;
  expect(out.connect).toHaveBeenCalledWith(destination);
  const pitch = source.playbackRate.setTargetAtTime.mock.calls;
  expect(pitch[0]![0]).toBeGreaterThan(pitch[1]![0] * 1.5);
  const gain = out.gain.setTargetAtTime.mock.calls;
  expect(gain).toHaveLength(2);
  expect(gain[1]![0]).toBeGreaterThan(gain[0]![0]);
  const wave = ctx.createBuffer.mock.results[0]!.value.getChannelData();
  const peak = wave.reduce((p: number, n: number) => Math.max(p, Math.abs(n)), 0) * gain[1]![0];
  expect(peak).toBeGreaterThan(0.16);
  expect(peak).toBeLessThan(0.35);
});

it('cuts at impact, isolates restarts, and never restarts after disposal', () => {
  const { cue, ctx } = setup();
  for (const stop of [() => cue.update(0), cue.silence, () => cue.update(NaN), cue.dispose]) {
    cue.update(0.8);
    const source = ctx.createBufferSource.mock.results.at(-1)!.value;
    stop();
    cue.silence();
    expect(source.stop).toHaveBeenCalledTimes(1);
    expect(source.stop.mock.calls[0]![0]).toBeLessThanOrEqual(2.012);
    source.onended?.();
    expect(source.disconnect).toHaveBeenCalled();
  }
  cue.update(1);
  expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(4);
});
