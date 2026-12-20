// @vitest-environment jsdom
import { signal } from '@preact/signals';
import { PerspectiveCamera, Vector3 } from 'three';
import { TARGETS } from '@/config/target-course';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { DEFAULT_CAREER, DRONES, VEHICLES } from '@/config/career';
import { createUiStateStore } from './stores';
import { createRunAudio } from './run-audio';
import * as approachSound from './approach-sound';
import { synthesize } from './run-audio-buffers';

class Param {
  value = 0;
  setTargetAtTime = vi.fn((value: number) => (this.value = value));
}

const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
const source = () => ({
  ...node(),
  buffer: null as AudioBuffer | null,
  loop: false,
  loopStart: 0,
  playbackRate: new Param(),
  start: vi.fn(),
  stop: vi.fn(),
});

function makeBuffer(numberOfChannels: number, length: number, sampleRate: number) {
  const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return {
    numberOfChannels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: (ch: number) => data[ch]!,
  };
}

const position = () => ({ positionX: new Param(), positionY: new Param(), positionZ: new Param() });
class Context extends EventTarget {
  listener = {
    ...position(),
    forwardX: new Param(),
    forwardY: new Param(),
    forwardZ: new Param(),
    upX: new Param(),
    upY: new Param(),
    upZ: new Param(),
  };
  createPanner = vi.fn(() => ({ ...node(), ...position(), rolloffFactor: 0, refDistance: 0 }));
  currentTime = 1;
  sampleRate = 48_000;
  state = 'running';
  destination = node();
  createGain = vi.fn(() => ({ ...node(), gain: new Param() }));
  createBuffer = vi.fn(makeBuffer);
  createWaveShaper = vi.fn(() => ({ ...node(), curve: new Float32Array() }));
  createBiquadFilter = vi.fn(() => ({ ...node(), frequency: new Param(), Q: new Param() }));
  createBufferSource = vi.fn(source);
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});
}

const flight = {
  engineOn: true,
  throttle: 0.3,
  crossedMach: false,
  phase: 'cruise',
  cause: 'ground',
} as const;
const crash = { ...flight, engineOn: false, phase: 'crashed' } as const;

it.each([44100, 48000, 96000])('builds a progressively stronger body and distant roll at %i Hz', (rate) => {
  const bank = synthesize(rate);
  for (const [motor] of bank.motors) {
    expect(motor).toHaveLength(rate);
    expect(motor!.every((sample) => Math.abs(sample) <= 1)).toBe(true);
    expect(motor!.some((sample) => Math.abs(sample) > 0.12)).toBe(true);
    expect(Math.abs(motor![0]! - motor!.at(-1)!)).toBeLessThan(0.04);
  }
  const stops = bank.blasts.flat();
  expect(stops).toHaveLength(15);
  stops.forEach((stop, index) => {
    stop.forEach((samples, channel) => {
      const previous = stops[index - 1]?.[channel];
      const energy = (data: Float32Array, start: number, end: number) =>
        data.subarray(start * rate, end * rate).reduce((sum, value) => sum + value * value, 0);
      if (previous)
        for (const [start, end, ratio] of [
          [0, 0.25, 1.1],
          [0.25, 1, 1.25],
          [1, 1.9, 1.25],
          [0, 2.35, 1.35],
        ] as const)
          expect(energy(samples, start, end), 'stop ' + index + ' at ' + start).toBeGreaterThan(
            ratio * energy(previous, start, end),
          );
      expect(samples.every((s) => Math.abs(s) <= 1)).toBe(true);
      expect(samples.at(-1)).toBeCloseTo(0);
      expect(samples.length / rate).toBeCloseTo(index < 6 ? 2.35 : 4.35);
      if (index >= 6) expect(energy(samples, 2.4, 4.2)).toBeGreaterThan(0);
    });
  });
});

it('reaches three distinct cached stops per vehicle and keeps water independent', () => {
  const { audio, ctx, play, ui } = setup();
  play();
  const unique = new Set<AudioBuffer>();
  const water = new Set<AudioBuffer>();
  VEHICLES.forEach(({ cap }, vehicle) => {
    const floor = VEHICLES[vehicle - 1]?.cap ?? 0;
    function hit(warhead: number, radius: number, splash = false) {
      ui.pause();
      ui.restart();
      const before = bursts(ctx).length;
      const levels = { ...DEFAULT_CAREER.levels, warhead, radius };
      audio.update({ ...crash, vehicle, levels, cause: splash ? 'water' : 'ground' });
      return bursts(ctx).slice(before);
    }
    const mid = (floor + cap) / 2;
    const stops = [floor, mid, cap].map((level) => {
      const result = hit(level, level);
      expect(result).toHaveLength(1);
      unique.add(result[0]!);
      return result[0]!;
    });
    expect(hit(0, 40)).toEqual(stops.slice(0, 2));
    expect(hit(40, 0)).toEqual(stops.slice(1));
    water.add(hit(cap, cap, true)[0]!);
  });
  expect(unique.size).toBe(15);
  expect(water.size).toBe(1);
});
const gesture = () => window.dispatchEvent(new Event('pointerdown'));
const cleanup: Array<() => void> = [];
function setup(ambient?: () => boolean, muted = signal(false), replay = signal(false)) {
  const ctx = new Context();
  const ctor = vi.fn(
    class {
      constructor() {
        return ctx;
      }
    },
  );
  vi.stubGlobal('AudioContext', ctor);
  const ui = createUiStateStore();
  const settings = signal(DEFAULT_SETTINGS);
  const audio = createRunAudio(ui, settings, ambient, muted, () => replay.value);
  cleanup.push(audio.dispose);
  function play() {
    ui.openGarage();
    gesture();
    ui.play();
  }
  return { ui, settings, audio, ctx, ctor, play };
}

afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('uses prewarmed PCM at the device rate and still waits for a gesture', () => {
  const samples = synthesize(48000);
  samples.noise[0]?.fill(0.25);
  const terminate = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate;
      onmessage?: (event: { data: typeof samples }) => void;
      postMessage() {
        this.onmessage?.({ data: samples });
      }
    },
  );
  const { ctor, play, audio, ctx } = setup();
  expect(ctor).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
  play();
  audio.update(flight);
  const voice = ctx.createBufferSource.mock.results[0]?.value;
  expect(voice.buffer.getChannelData(0)[0]).toBe(0.25);
});

it('unlocks ambience on the toggle click itself', () => {
  const enabled = signal(false);
  const { ui, audio, ctx } = setup(() => enabled.value);
  ui.openGarage();
  ui.play();
  gesture();
  enabled.value = true;
  window.dispatchEvent(new Event('click'));
  audio.environment(0, 0);
  expect(ctx.createBufferSource).toHaveBeenCalledOnce();
});

it('mixes optional wind and rain and respects pause', () => {
  const enabled = signal(true);
  const { ui, audio, ctx, play } = setup(() => enabled.value);
  play();
  audio.environment(50, 0);
  expect(ctx.createBufferSource).toHaveBeenCalledOnce();
  const wind = ctx.createBufferSource.mock.results[0]!.value;
  expect(wind.loop).toBe(true);
  audio.environment(250, 1);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
  audio.update(flight);
  enabled.value = false;
  audio.environment(50, 1);
  expect(wind.stop).toHaveBeenCalledOnce();
  expect(ctx.createBufferSource.mock.results[2]!.value.stop).not.toHaveBeenCalled();
  enabled.value = true;
  audio.environment(30, 0);
  ui.pause();
  expect(ctx.createBufferSource.mock.results.at(-1)!.value.stop).toHaveBeenCalled();
});

it('waits for a gesture, respects mute and leaves the pad silent', () => {
  const { ui, audio, ctx, ctor, settings } = setup();
  ui.openGarage();
  ui.play();
  audio.update(flight);
  settings.value = { ...DEFAULT_SETTINGS, masterVolume: 0 };
  gesture();
  expect(ctor).not.toHaveBeenCalled();
  settings.value = DEFAULT_SETTINGS;
  window.dispatchEvent(new KeyboardEvent('keydown'));
  gesture();
  expect(ctor).toHaveBeenCalledOnce();
  audio.update({ ...flight, phase: 'prelaunch', engineOn: false });
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
});

it('spools up one cached motor per drone and keeps ignition only on the rail', () => {
  const { audio, ctx, ui, play, settings } = setup();
  play();
  const motors: AudioBuffer[] = [];
  const pitches = new Set<number>();
  for (const vehicle of DRONES.keys()) {
    ui.pause();
    ui.restart();
    const frame = { ...flight, drone: true, vehicle, throttle: 1, ageS: 0 };
    const before = ctx.createBufferSource.mock.calls.length;
    audio.launch(new Vector3(), frame);
    expect(bursts(ctx)).toHaveLength(vehicle === 0 ? 0 : 1);
    audio.update(frame);
    const motor = ctx.createBufferSource.mock.results.at(-1)!.value;
    expect(motor.loop).toBe(true);
    motors.push(motor.buffer);
    const gain = motor.connect.mock.calls[0][0].gain;
    const idle = gain.value;
    const pitch = motor.playbackRate.value;
    expect(idle).toBeGreaterThan(0);
    audio.update({ ...frame, ageS: 10 });
    expect(gain.value).toBeGreaterThan(idle * 3);
    expect(motor.playbackRate.value).toBeGreaterThan(pitch);
    pitches.add(motor.playbackRate.value);
    const full = gain.value;
    audio.update({ ...frame, ageS: 11, throttle: 0.4 });
    expect(gain.value).toBeLessThan(full);
    audio.update({ ...frame, phase: 'coast', engineOn: false });
    expect(gain.value).toBe(0);
    expect(ctx.createBufferSource.mock.calls.length - before).toBe(vehicle === 1 ? 2 : 1);
    settings.value = { ...DEFAULT_SETTINGS, effectsVolume: 0 };
    expect(motor.stop).toHaveBeenCalledOnce();
    settings.value = DEFAULT_SETTINGS;
  }
  expect(new Set(motors).size).toBe(3);
  expect(motors[1]).toBe(motors[2]);
  expect(motors[3]).toBe(motors[4]);
  expect(motors[4]).toBe(motors[5]);
  expect(pitches.size).toBe(6);
});

it('adjusts the original engine with throttle, fades to zero on coast and reuses the buffer', () => {
  const { audio, ctx, play, settings } = setup();
  play();
  audio.update(flight);
  const gains = () => ctx.createGain.mock.results.map((g) => g.value.gain.value);
  const before = gains();
  audio.update({ ...flight, throttle: 1 });
  // Only the base engine is already sounding at 30%. The upper roll joins above half power.
  const louder = gains().findIndex((value, i) => before[i] > 0 && value > before[i]);
  expect(louder).toBeGreaterThanOrEqual(0);
  expect(ctx.createBiquadFilter.mock.results.some((f) => f.value.frequency.value === 1850)).toBe(true);
  audio.update({ ...flight, phase: 'coast', engineOn: false });
  expect(gains()[louder]).toBe(0);
  audio.update(flight);
  expect(gains()[louder]).toBeGreaterThan(0);
  expect(
    ctx.createBuffer.mock.calls.filter(
      ([channels, frames]) => channels === 1 && frames === 2 * ctx.sampleRate,
    ),
  ).toHaveLength(1);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
  expect(ctx.createBufferSource.mock.results[0]?.value.loop).toBe(true);
  settings.value = { ...DEFAULT_SETTINGS, masterVolume: 0.15 };
  expect(gains()).toContain(0.15);
  settings.value = { ...DEFAULT_SETTINGS, masterVolume: 0 };
  expect(ctx.createBufferSource.mock.results[0]?.value.stop).toHaveBeenCalled();
});

it('keeps the original sound through half power, then blends in a reusable roll and cuts it on coast', () => {
  const { ctx, audio, play, ui } = setup();
  play();
  const cached = ctx.createBuffer.mock.calls.length;
  const drive = (throttle: number) => audio.update({ ...flight, throttle });
  for (const throttle of [0.3, 0.5]) {
    drive(throttle);
    expect(ctx.createBiquadFilter.mock.results.map((f) => f.value.frequency.value)).toEqual(
      expect.arrayContaining([110, 350 + 1500 * throttle]),
    );
    const gains = ctx.createGain.mock.results.map((g) => g.value.gain.value);
    expect(gains).toEqual(
      expect.arrayContaining([DEFAULT_SETTINGS.masterVolume, 0.25, Math.sqrt(throttle), 1.35, 0.35]),
    );
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    expect(ctx.createBuffer).toHaveBeenCalledTimes(cached);
  }
  drive(0.51);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
  const source = ctx.createBufferSource.mock.results[1]!.value;
  const roll = source.connect.mock.calls[0][0].gain;
  expect(source.loop).toBe(true);
  expect(roll.value).toBeCloseTo(0.0004, 6);
  drive(0.75);
  expect(roll.value).toBeCloseTo(0.25);
  drive(1);
  expect(roll.setTargetAtTime).toHaveBeenLastCalledWith(1, ctx.currentTime, 0.035);
  drive(0.5);
  expect(roll.setTargetAtTime).toHaveBeenLastCalledWith(0, ctx.currentTime, 0.012);
  drive(1);
  audio.update({ ...flight, phase: 'coast', engineOn: false, throttle: 1 });
  expect(roll.value).toBe(0);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
  ui.pause();
  expect(source.stop).toHaveBeenCalledOnce();
  ui.resume();
  drive(0.45);
  expect(ctx.createBufferSource).toHaveBeenCalledTimes(3);
  drive(1);
  expect(ctx.createBufferSource.mock.results.at(-1)!.value.buffer).toBe(source.buffer);
  expect(ctx.createBuffer).toHaveBeenCalledTimes(cached);
});

function bursts(ctx: Context) {
  return ctx.createBufferSource.mock.results
    .filter((s) => !s.value.loop || s.value.loopStart > 0)
    .map((s) => s.value.buffer as AudioBuffer);
}

it('plays scan and evasion once in live flight and consumes muted transitions', () => {
  const muted = signal(false);
  const { audio, ctx, ui, play, settings } = setup(undefined, muted);
  play();
  function phase(phase: 'scan' | 'clear' | 'incoming' | 'evaded') {
    const frame = { ...flight, engineOn: false, defence: { phase } };
    audio.update(frame);
    audio.update(frame);
  }
  phase('scan');
  phase('incoming');
  expect(bursts(ctx)).toHaveLength(1);
  phase('evaded');
  const [scan, evaded] = bursts(ctx);
  expect(bursts(ctx)).toHaveLength(2);
  expect(scan).not.toBe(evaded);
  for (const cue of [scan!, evaded!]) {
    expect(cue.duration).toBeLessThan(0.6);
    const peak = cue.getChannelData(0).reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    expect(peak).toBeGreaterThan(0.05);
    expect(peak).toBeLessThan(0.4);
  }
  ui.pause();
  ui.restart();
  phase('scan');
  phase('clear');
  expect(bursts(ctx)).toEqual([scan, evaded, scan]);
  ui.pause();
  ui.restart();
  muted.value = true;
  phase('scan');
  muted.value = false;
  phase('scan');
  settings.value = { ...DEFAULT_SETTINGS, effectsVolume: 0 };
  phase('evaded');
  settings.value = DEFAULT_SETTINGS;
  phase('evaded');
  expect(bursts(ctx)).toHaveLength(3);
});

it('uses the flying and recorded vehicles for the whistle and the contact vehicle for the blast', () => {
  const create = vi.spyOn(approachSound, 'createApproachSound');
  const replay = signal(false);
  const { audio, ui, ctx, play } = setup(undefined, undefined, replay);
  play();
  const update = vi.spyOn(create.mock.results[0]!.value, 'update');
  const coast = { ...flight, engineOn: false };
  audio.update(coast, false, 0.3);
  expect(update).toHaveBeenLastCalledWith(0.3, 0);
  for (const vehicle of VEHICLES.keys()) {
    for (const practice of [false, true]) {
      audio.update({ ...coast, vehicle }, practice, 0.6);
      expect(update).toHaveBeenLastCalledWith(0.6, vehicle);
    }
  }
  const contact = { ...crash, vehicle: 4 };
  audio.update(contact, false, 1);
  expect(update).toHaveBeenLastCalledWith(0, 4);
  ui.crash('terrain');
  replay.value = true;
  for (const vehicle of VEHICLES.keys()) {
    audio.replayApproach(0.7, vehicle);
    expect(update).toHaveBeenLastCalledWith(0.7, vehicle);
  }
  audio.replayApproach(0.5);
  expect(update).toHaveBeenLastCalledWith(0.5, 0);
  audio.replayContact(contact);
  expect(update).toHaveBeenLastCalledWith(0, 4);
  audio.stopReplaySound();
  audio.replayApproach(0.5, 1);
  audio.replayContact(contact);
  expect(update).toHaveBeenLastCalledWith(0, 4);
  const [live, recorded, override] = bursts(ctx);
  expect(live?.duration).toBe(4.35);
  expect(recorded).toBe(live);
  expect(override).toBe(live);
});

it('shares rocket whistles and blasts across six drones using each aircraft’s own upgrade range', () => {
  const create = vi.spyOn(approachSound, 'createApproachSound');
  const replay = signal(false);
  const { audio, ui, ctx, play } = setup(undefined, undefined, replay);
  play();
  const update = vi.spyOn(create.mock.results[0]!.value, 'update');
  const contact = (vehicle: number, level: number, drone: boolean) => ({
    ...crash,
    vehicle,
    drone,
    levels: { ...DEFAULT_CAREER.levels, warhead: level, radius: level },
  });
  for (const vehicle of DRONES.keys()) {
    audio.update({ ...flight, vehicle, drone: true }, false, 0.6);
    expect(update).toHaveBeenLastCalledWith(0.6, Math.min(vehicle, 4));
  }
  audio.update(contact(4, 40, false));
  const full = bursts(ctx).at(-1);
  ui.pause();
  ui.restart();
  audio.update(contact(4, 36, true));
  expect(bursts(ctx).at(-1)).toBe(full);
  ui.pause();
  ui.restart();
  audio.update(contact(5, 40, true));
  expect(bursts(ctx).at(-1)).toBe(full);
  ui.crash('terrain');
  replay.value = true;
  audio.replayApproach(0.7, 5);
  expect(update).toHaveBeenLastCalledWith(0.7, 4);
  audio.replayContact(contact(4, 32, false));
  const base = bursts(ctx).at(-1);
  expect(base).not.toBe(full);
  audio.replayContact(contact(5, 36, true));
  expect(update).toHaveBeenLastCalledWith(0, 4);
  expect(bursts(ctx).at(-1)).toBe(base);
  expect(bursts(ctx)).toHaveLength(5);
});

it('routes the approach through live and replay effects with the same mute and stop controls', () => {
  const muted = signal(false);
  const replay = signal(false);
  const { audio, ctx, ui, settings, play } = setup(undefined, muted, replay);
  play();
  const approach = () => ctx.createBufferSource.mock.results.at(-1)!.value;
  const coast = { ...flight, engineOn: false };
  audio.update(coast, false, 0.4);
  const live = approach();
  expect(live.loop).toBe(true);
  expect(live.stop).not.toHaveBeenCalled();
  ui.pause();
  expect(live.stop).toHaveBeenCalledOnce();
  ui.resume();
  audio.update(coast, true, 0.7);
  const resumed = approach();
  audio.update(crash, false, 1);
  expect(resumed.stop).toHaveBeenCalledOnce();
  ui.crash('terrain');
  replay.value = true;
  audio.replayApproach(0.7);
  const playback = approach();
  expect(playback.buffer).toBe(live.buffer);
  expect(playback.playbackRate.value).toBe(resumed.playbackRate.value);
  expect(playback.playbackRate.value).not.toBe(live.playbackRate.value);
  muted.value = true;
  expect(playback.stop).toHaveBeenCalledOnce();
  audio.replayContact(crash);
  muted.value = false;
  settings.value = { ...DEFAULT_SETTINGS, effectsVolume: 0 };
  audio.replayContact(crash);
  expect(approach()).toBe(playback);
  expect(bursts(ctx)).toHaveLength(1);
  settings.value = DEFAULT_SETTINGS;
  audio.replayApproach(0.5);
  expect(approach().stop).not.toHaveBeenCalled();
  audio.stopReplaySound();
  expect(approach().stop).toHaveBeenCalledOnce();
  audio.replayApproach(0.9);
  expect(approach().stop).not.toHaveBeenCalled();
  audio.dispose();
  expect(approach().stop).toHaveBeenCalledOnce();
});

it.each([true, false])('replays spatial debris with exactly one collapse (scenery damage %s)', (building) => {
  const replay = signal(false);
  const { audio, ctx, ui, play } = setup(undefined, undefined, replay);
  play();
  const position = new Vector3(4, 10, 35);
  const hit = { ...TARGETS[0]!, model: 'Hangar', x: 4, y: 10, z: 35, range: 35 };
  const contact = { ...crash, position, hit };
  audio.update(contact);
  if (building) audio.collapse();
  audio.propBurst();
  const live = ctx.createBufferSource.mock.results.map((r) => r.value);
  ui.crash('terrain');
  replay.value = true;
  const camera = new PerspectiveCamera();
  camera.position.z = 55;
  audio.replayContact(contact, building);
  audio.replayScene(camera, position, false);
  expect(ctx.listener.positionZ.value).toBe(55);
  expect(bursts(ctx)).toHaveLength(building ? 5 : 4);
  camera.position.z = 115;
  audio.replayScene(camera, position, true);
  audio.replayScene(camera, position, true);
  expect(ctx.listener.positionZ.value).toBe(115);
  const copies = ctx.createBufferSource.mock.results.slice(3).map((r) => r.value);
  expect(copies).toHaveLength(3);
  copies.forEach((copy, i) => {
    expect(copy.buffer).toBe(live[i].buffer);
    expect(copy.playbackRate.value).toBe(live[i].playbackRate.value);
    expect(copy.connect.mock.calls[0][0]).toBe(live[i].connect.mock.calls[0][0]);
  });
  audio.replayContact(contact);
  audio.stopReplaySound();
  audio.replayScene(camera, position, true);
  expect(bursts(ctx)).toHaveLength(7);
});

it('plays ordinary replay debris without collapse and discards a pending flash across mute', () => {
  const replay = signal(false);
  const muted = signal(false);
  const { audio, ctx, ui, play } = setup(undefined, muted, replay);
  play();
  ui.crash('terrain');
  replay.value = true;
  const camera = new PerspectiveCamera();
  const position = new Vector3();
  const hit = { ...TARGETS.find((t) => t.model === 'Tank')!, x: 0, y: 0, z: 0, range: 1 };
  const contact = { ...crash, position, hit };
  audio.replayContact(contact);
  audio.replayScene(camera, position, true);
  expect(bursts(ctx).map((b) => b.duration)).toEqual([2.35, 1.15]);
  expect(ctx.createBufferSource.mock.results.at(-1)!.value.playbackRate.value).toBe(1);
  audio.replayContact(contact);
  muted.value = true;
  muted.value = false;
  audio.replayScene(camera, position, true);
  expect(bursts(ctx)).toHaveLength(3);
});

it('reuses the live impact at replay contact and cuts its tail on seek, pause or exit', () => {
  const replay = signal(false);
  const { audio, ctx, ui, play, settings } = setup(undefined, undefined, replay);
  settings.value = { ...DEFAULT_SETTINGS, effectsVolume: 0.37 };
  const contact = { ...crash, vehicle: 3 };
  play();
  audio.replayContact(contact);
  expect(bursts(ctx)).toHaveLength(0);
  audio.update(contact);
  ui.crash('terrain');
  audio.replayContact(contact);
  expect(bursts(ctx)).toHaveLength(1);
  replay.value = true;
  audio.replayContact(contact, true);
  audio.replayApproach(0);
  expect(bursts(ctx).map((b) => b.duration)).toEqual([4.35, 4.35, 2.1]);
  expect(bursts(ctx)[1]).toBe(bursts(ctx)[0]);
  const effectsBus = ctx.createGain.mock.results.find((g) => g.value.gain.value === 0.37)!.value;
  const contactFilter = ctx.createBufferSource.mock.results.at(-1)!.value.connect.mock.calls[0][0];
  expect(contactFilter.connect).toHaveBeenCalledWith(ctx.createPanner.mock.results[2]!.value);
  audio.stopReplaySound();
  expect(ctx.createBufferSource.mock.results.every((s) => s.value.stop.mock.calls.length)).toBe(true);
  audio.replayContact({ ...crash, cause: 'water' });
  expect(bursts(ctx).at(-1)?.duration).toBe(1.52);
  expect(ctx.createBufferSource.mock.results.at(-1)!.value.connect).toHaveBeenCalledWith(effectsBus);
  replay.value = false;
  expect(ctx.createBufferSource.mock.results.at(-1)!.value.stop).toHaveBeenCalledOnce();
  replay.value = true;
  audio.replayContact({ ...crash, cause: 'outOfBounds' }, true);
  expect(bursts(ctx)).toHaveLength(4);
  audio.replayContact(contact);
  const echo = ctx.createBufferSource.mock.results.at(-1)!.value;
  expect(echo.loop).toBe(true);
  replay.value = false;
  expect(echo.stop).toHaveBeenCalledOnce();
  replay.value = true;
  audio.replayApproach(0);
  expect(bursts(ctx)).toHaveLength(5);
  ui.restart();
  audio.update(crash);
  expect(bursts(ctx)).toHaveLength(6);
});

function rms(sound: AudioBuffer, from: number, to: number, channel = 0) {
  const start = Math.round(from * sound.sampleRate);
  const end = Math.round(to * sound.sampleRate);
  const samples = sound.getChannelData(channel);
  let energy = 0;
  for (let i = start; i < end; i++) energy += samples[i]! ** 2;
  return Math.sqrt(energy / (end - start));
}

it.each([44_100, 48_000, 96_000])('adds an uneven stereo bass roll with a smooth join at %i Hz', (rate) => {
  const { ctx, audio, play } = setup();
  ctx.sampleRate = rate;
  play();
  audio.update({ ...flight, throttle: 1 });
  const loop = ctx.createBufferSource.mock.results.find(
    (s) => s.value.loop && s.value.buffer.numberOfChannels === 2,
  );
  expect(loop).toBeDefined();
  const sound = loop!.value.buffer as AudioBuffer;
  expect(sound.duration).toBeCloseTo(5.3);
  const levels = Array.from({ length: 50 }, (_, i) => rms(sound, i * 0.1, (i + 1) * 0.1));
  expect(Math.max(...levels)).toBeGreaterThan(1.55 * Math.min(...levels));
  const level = rms(sound, 0, sound.duration);
  const balance = rms(sound, 0, sound.duration, 1) / level;
  expect(balance).toBeGreaterThan(0.95);
  expect(balance).toBeLessThan(1.05);
  expect(level).toBeGreaterThan(0.15);
  expect(level).toBeLessThan(0.29);
  const left = sound.getChannelData(0);
  const right = sound.getChannelData(1);
  expect(left.some((s, i) => Math.abs(s - right[i]!) > 0.02)).toBe(true);
  for (const samples of [left, right]) {
    expect(samples.every((s) => Math.abs(s) < 0.8)).toBe(true);
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(0.06);
    let bass = 0;
    let energy = 0;
    const pole = 1 - Math.exp((-2 * Math.PI * 180) / rate);
    for (const sample of samples) {
      bass += pole * (sample - bass);
      energy += bass * bass;
    }
    const share = energy / (samples.length * level ** 2);
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.95);
  }
});

it.each([44_100, 48_000, 96_000])(
  'renders two cracks and a distinct, heavier stereo impact at %i Hz',
  (rate) => {
    const { audio, ctx, play } = setup();
    ctx.sampleRate = rate;
    play();
    audio.update({ ...flight, crossedMach: true });
    audio.update({ ...crash, vehicle: 3, crossedMach: true });
    const sounds = bursts(ctx);
    expect(sounds).toHaveLength(2);
    const boom = sounds[0]!;
    const hit = sounds[1]!;
    expect(boom.duration).toBeCloseTo(1.15);
    expect(hit.duration).toBeCloseTo(4.35);
    for (const sound of sounds) {
      expect(sound.sampleRate).toBe(rate);
      expect(sound.numberOfChannels).toBe(2);
      expect(rms(sound, 0, 0.025)).toBeGreaterThan(0.25);
      expect(rms(sound, sound.duration - 0.03, sound.duration)).toBeLessThan(0.004);
      const left = sound.getChannelData(0);
      const right = sound.getChannelData(1);
      expect(left[300]).toBe(right[300]);
      expect(left.some((sample, i) => Math.abs(sample - right[i]!) > 0.03)).toBe(true);
      expect(left.every((s) => Math.abs(s) <= 1)).toBe(true);
      expect(right.every((s) => Math.abs(s) <= 1)).toBe(true);
    }
    const gap = rms(boom, 0.065, 0.092);
    expect(rms(boom, 0, 0.025)).toBeGreaterThan(1.6 * gap);
    expect(rms(boom, 0.095, 0.12)).toBeGreaterThan(1.6 * gap);
    expect(rms(boom, 0.22, 0.35)).toBeGreaterThan(0.025);
    expect(rms(hit, 0.5, 0.75)).toBeGreaterThan(2 * rms(boom, 0.5, 0.75));
    expect(rms(hit, 1, 1.35)).toBeGreaterThan(0.008);
    const lateRoll = rms(hit, 1.355, 1.44);
    expect(lateRoll).toBeGreaterThan(1.25 * rms(hit, 1.24, 1.33));
    expect(lateRoll).toBeLessThan(0.12 * rms(hit, 0, 0.05));
  },
);

it.each(['Tank', 'Barracks', 'Headquarters', 'Hangar'])('plays only physical sounds on %s hits', (model) => {
  const { audio, ctx, play } = setup();
  play();
  const hit = { ...TARGETS[0]!, model, x: 1, y: 2, z: 3, range: 4 };
  audio.update({ ...crash, hit });
  expect(bursts(ctx).map((b) => b.duration)).toEqual([2.35]);
  audio.propBurst();
  audio.propBurst();
  expect(bursts(ctx).map((b) => b.duration)).toEqual(model === 'Tank' ? [2.35, 1.15] : [2.35, 1.15, 2.1]);
  if (model !== 'Tank') {
    audio.collapse();
    const sounds = bursts(ctx);
    expect(sounds).toHaveLength(3);
    expect(sounds[2]!.duration).toBe(2.1);
    expect(rms(sounds[2]!, 0.5, 0.95)).toBeGreaterThan(0.06);
    expect(rms(sounds[2]!, 1.1, 1.35)).toBeGreaterThan(0.015);
    expect(rms(sounds[2]!, 2.04, 2.1)).toBeLessThan(0.005);
  }
});
it('layers one collapse on a scenery impact without any score sample', () => {
  expect(synthesize(44100)).not.toHaveProperty('score');
  const { audio, ctx, play } = setup();
  play();
  audio.update(crash);
  audio.collapse();
  audio.collapse();
  expect(bursts(ctx).map((b) => b.duration)).toEqual([2.35, 2.1]);
});
it('uses a distinct cached prop cue on the secondary flash and respects mute and pause', () => {
  const { audio, ctx, play, settings, ui } = setup();
  play();
  const allocated = ctx.createBuffer.mock.calls.length;
  audio.update(crash);
  expect(bursts(ctx)).toHaveLength(1);
  audio.propBurst();
  const [impact, prop] = bursts(ctx);
  expect(prop).not.toBe(impact);
  expect(prop!.duration).toBeCloseTo(1.15);
  expect(rms(prop!, 0, 0.025)).toBeGreaterThan(0.25);
  expect(rms(prop!, 1.12, 1.15)).toBeLessThan(0.004);
  ui.pause();
  audio.propBurst();
  ui.resume();
  settings.value = { ...DEFAULT_SETTINGS, masterVolume: 0 };
  audio.propBurst();
  expect(bursts(ctx)).toHaveLength(2);
  expect(ctx.createBuffer.mock.calls.length).toBe(allocated);
});

it('protects the combined mix before the master fader with a soft peak ceiling', () => {
  const { ctx, settings, play } = setup();
  play();
  expect(ctx.createWaveShaper).toHaveBeenCalledOnce();
  const limiter = ctx.createWaveShaper.mock.results[0]?.value;
  const curve = limiter.curve as Float32Array;
  expect(Math.min(...curve)).toBeGreaterThan(-0.95);
  expect(Math.max(...curve)).toBeLessThan(0.95);
  expect(curve[Math.floor(curve.length / 2)]).toBe(0);
  expect(curve.every((s, i) => !i || s >= curve[i - 1]!)).toBe(true);
  const master = limiter.connect.mock.calls[0][0];
  settings.value = { ...DEFAULT_SETTINGS, masterVolume: 0.25 };
  expect(master.gain.value).toBe(0.25);
  expect(master.connect).toHaveBeenCalledWith(ctx.destination);
});

it('fires one protected boom then one impact, resets on retry and reuses the cues', () => {
  const { audio, ctx, ui, play } = setup();
  play();
  const allocated = ctx.createBuffer.mock.calls.length;
  for (let i = 0; i < 5; i++) audio.update({ ...flight, crossedMach: true });
  expect(bursts(ctx)).toHaveLength(1);
  audio.update({ ...crash, crossedMach: true });
  expect(bursts(ctx)).toHaveLength(2);
  ui.pause();
  expect(ctx.createBufferSource.mock.results.every((s) => s.value.stop.mock.calls.length > 0)).toBe(true);
  ui.resume();
  audio.update({ ...crash, crossedMach: true });
  expect(bursts(ctx)).toHaveLength(2);
  ui.crash('terrain');
  ui.restart();
  audio.update({ ...crash, crossedMach: true, cause: 'shockwave' });
  expect(bursts(ctx)).toHaveLength(3);
  expect(bursts(ctx)[2]).toBe(bursts(ctx)[1]);
  ui.pause();
  ui.restart();
  audio.update({ ...crash, cause: 'outOfBounds' });
  expect(bursts(ctx)).toHaveLength(3);
  expect(ctx.createBuffer.mock.calls.length).toBe(allocated);
});

it('silences on pause or tab hide without requiring another frame, then releases everything', () => {
  const { ui, audio, ctx, play, ctor } = setup();
  play();
  const visibility = vi.spyOn(document, 'hidden', 'get');
  const currentVoice = () => ctx.createBufferSource.mock.results.at(-1)?.value;
  audio.update(flight);
  ui.pause();
  expect(currentVoice().stop).toHaveBeenCalled();
  ui.resume();
  audio.update(flight);
  expect(currentVoice().stop).not.toHaveBeenCalled();
  visibility.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(currentVoice().stop).toHaveBeenCalled();
  visibility.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  audio.update(flight);
  audio.dispose();
  expect(currentVoice().stop).toHaveBeenCalled();
  gesture();
  audio.dispose();
  expect(ctx.close).toHaveBeenCalledOnce();
  expect(ctor).toHaveBeenCalledOnce();
});

it('survives denied playback and retries a suspended context on a later gesture', () => {
  const { audio, play, ctx } = setup();
  ctx.state = 'suspended';
  ctx.resume.mockRejectedValueOnce(new Error('blocked'));
  play();
  audio.update(flight);
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
  gesture();
  expect(ctx.resume).toHaveBeenCalledTimes(2);
});

it('keeps the session usable without Web Audio', () => {
  const { audio, play } = setup();
  vi.stubGlobal('AudioContext', undefined);
  play();
  audio.update(flight);
  audio.update(crash);
});

it('anchors ignition and impact, follows the camera and moves the audible engine through a coast', () => {
  const { audio, ctx, ui } = setup();
  ui.openGarage();
  ui.play();
  gesture();
  const camera = new PerspectiveCamera();
  const subject = new Vector3(4, 9, -20);
  audio.scene(camera, subject, 0);
  audio.launch(subject);
  audio.launch(subject);
  audio.update({ ...flight, throttle: 1 });
  const sources = () => ctx.createBufferSource.mock.results.map((s) => s.value);
  const roll = sources().find((s) => s.loop && s.buffer.numberOfChannels === 2);
  const startRate = roll.playbackRate.value;
  const emitters = ctx.createPanner.mock.results.map((p) => p.value);
  expect(emitters).toHaveLength(3);
  expect(emitters.every((p) => p.refDistance === 14 && p.rolloffFactor === 0.68)).toBe(true);
  const cutoffs = () => ctx.createBiquadFilter.mock.results.map((f) => f.value.frequency.value);
  const near = cutoffs();
  camera.position.set(100, 4, 1);
  camera.rotation.z = Math.PI / 2;
  subject.x = 12;
  audio.scene(camera, subject, 320);
  expect(ctx.listener.positionX.value).toBe(100);
  expect(ctx.listener.upX.value).toBeCloseTo(-1);
  expect(ctx.listener.forwardZ.value).toBeCloseTo(-1);
  expect(roll.playbackRate.value).toBeGreaterThan(startRate);
  expect(emitters.map((p) => p.positionX.value)).toEqual(expect.arrayContaining([4, 12]));
  expect(cutoffs().some((hz, i) => hz > 1200 && hz < (near[i] ?? 0))).toBe(true);
  audio.update({ ...flight, engineOn: false });
  audio.scene(camera, subject, 240);
  expect(sources().filter((s) => s.loop)).toHaveLength(3);
  audio.update({ ...crash, position: subject, cause: 'water' });
  audio.update({ ...crash, position: subject, cause: 'water' });
  subject.x = 33;
  audio.scene(camera, subject, 0);
  expect(emitters.map((p) => p.positionX.value)).toEqual(expect.arrayContaining([4, 12]));
  expect(bursts(ctx).map((b) => b.duration)).toEqual([0.84, 1.52]);
  for (const b of bursts(ctx)) {
    expect(rms(b, 0, 0.07)).toBeGreaterThan(0.08);
    expect(rms(b, b.duration - 0.02, b.duration)).toBeLessThan(0.005);
  }
});

it('stops only the muted channel without playing score cues in flight', () => {
  const { audio, ctx, play, settings } = setup(() => true);
  play();
  audio.environment(50, 0);
  const wind = ctx.createBufferSource.mock.results[0]?.value;
  audio.update(flight);
  audio.update(flight);
  const engine = ctx.createBufferSource.mock.results.find((s) => s.value.loop && s.value !== wind)?.value;
  expect(bursts(ctx)).toHaveLength(0);
  settings.value = { ...DEFAULT_SETTINGS, effectsVolume: 0 };
  expect(engine.stop).toHaveBeenCalledOnce();
  expect(wind.stop).not.toHaveBeenCalled();
  audio.update(flight);
  settings.value = { ...DEFAULT_SETTINGS, ambienceVolume: 0 };
  expect(wind.stop).toHaveBeenCalledOnce();
  audio.update(flight);
  expect(bursts(ctx)).toHaveLength(0);
});

it('drops interrupted sources without re-triggering queued launches or prop sounds', () => {
  const { audio, ctx, play } = setup();
  play();
  const p = new Vector3(1, 2, 3);
  audio.launch(p);
  audio.update(flight);
  ctx.state = 'suspended';
  ctx.dispatchEvent(new Event('statechange'));
  expect(ctx.createBufferSource.mock.results.every((s) => s.value.stop.mock.calls.length)).toBe(true);
  audio.update(crash);
  audio.propBurst();
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  audio.launch(p);
  audio.update(crash);
  audio.propBurst();
  expect(bursts(ctx)).toHaveLength(1);
});

it('closes a partial graph if buffer setup fails and tries again on a later gesture', () => {
  const { ctx, audio, play, ctor } = setup();
  ctx.createBuffer.mockImplementationOnce(() => {
    throw new Error('audio buffer unavailable');
  });
  play();
  expect(ctx.close).toHaveBeenCalledOnce();
  audio.update(flight);
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
  gesture();
  audio.update(flight);
  expect(ctor).toHaveBeenCalledTimes(2);
  expect(ctx.createBufferSource).toHaveBeenCalledOnce();
});

it('respects portal mute before and after an audio gesture', () => {
  const muted = signal(true);
  const { play, audio, ctor, ctx } = setup(undefined, muted);
  play();
  expect(ctor).not.toHaveBeenCalled();
  muted.value = false;
  gesture();
  audio.update(flight);
  expect(ctx.createBufferSource).toHaveBeenCalled();
  muted.value = true;
  expect(ctx.createBufferSource.mock.results[0]?.value.stop).toHaveBeenCalled();
});

it('adds one low blast layer only on a campaign victory', () => {
  const { audio, ctx, play, ui } = setup();
  play();
  const victory = {
    ...crash,
    wonFinale: true,
    vehicle: 4,
    levels: { ...DEFAULT_CAREER.levels, warhead: 40, radius: 40 },
  };
  audio.update(victory);
  audio.update(victory);
  expect(bursts(ctx)).toHaveLength(2);
  expect(ctx.createBufferSource.mock.results.some((s) => s.value.playbackRate.value < 0.7)).toBe(true);
  ui.pause();
  ui.restart();
  audio.update(victory, true);
  expect(bursts(ctx)).toHaveLength(3);
});

it('keeps the heavy echo through impact and releases it when garage results open', () => {
  const { audio, ui, ctx, play } = setup();
  play();
  audio.update({ ...crash, vehicle: 4 });
  const tail = ctx.createBufferSource.mock.results.at(-1)!.value;
  expect(tail.loop).toBe(true);
  expect(tail.loopStart).toBeGreaterThan(2);
  expect(tail.stop).not.toHaveBeenCalled();
  ui.crash('terrain');
  expect(tail.stop).toHaveBeenCalledOnce();
  audio.dispose();
});

it('lets the low victory layer finish across the wash and cuts it on film skip', () => {
  const { audio, ui, ctx, play } = setup();
  play();
  audio.update({ ...crash, vehicle: 4, wonFinale: true });
  const sources = ctx.createBufferSource.mock.results.map((s) => s.value);
  const low = sources.find((source) => source.playbackRate.value < 0.7)!;
  expect(low.loop).toBe(false);
  ui.crash('terrain');
  expect(sources.filter((source) => source !== low).every((source) => source.stop.mock.calls.length)).toBe(
    true,
  );
  expect(low.stop).not.toHaveBeenCalled();
  audio.endFilm();
  expect(low.stop).toHaveBeenCalledOnce();
  audio.dispose();
});
