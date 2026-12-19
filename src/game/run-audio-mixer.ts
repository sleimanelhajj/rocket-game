/** Cached source routing and performance controls. Spec: docs/specs/run-audio.md */
import type { Camera } from 'three';
import { createApproachSound } from './approach-sound';
import { renderSounds, ROLL, type Samples } from './run-audio-buffers';
import { mixBus, outdoorMix, stage, type Point } from './run-audio-stage';
const ENGINE = { rumbleHz: 110, bass: 1.35, hiss: 0.35, lowHz: 350, highHz: 1850, smoothS: 0.04 };

const AIR = { lowHz: 480, highHz: 2260, gain: 0.26, fullMps: 340, smoothS: 0.08 };
/** Split one loop into a low rumble and brighter air noise, with one shared power envelope. */
function engineVoice(ctx: AudioContext, source: AudioBufferSourceNode, output: AudioNode) {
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

export function createMixer(ctx: AudioContext, samples?: Samples) {
  const output = ctx.createGain();
  output.connect(ctx.destination);
  const mix = mixBus(ctx, output);
  const effects = ctx.createGain();
  const ambience = ctx.createGain();
  effects.connect(mix);
  const approach = createApproachSound(ctx, effects);
  ambience.connect(mix);
  const scene = stage(ctx, effects);
  const sounds = renderSounds(ctx, samples);
  const outdoors = outdoorMix(ctx, sounds.weather, ambience);
  let victoryBoom: AudioBufferSourceNode | undefined;
  const playing = new Set<AudioBufferSourceNode>();
  let voice: ReturnType<typeof engineVoice> | undefined;
  const rollGain = ctx.createGain();
  rollGain.connect(scene.flight.input);
  let roll: AudioBufferSourceNode | undefined;
  let rollLevel = 0;
  const air = ctx.createBiquadFilter();
  air.type = 'bandpass';
  const rush = ctx.createGain();
  air.connect(rush);
  rush.connect(scene.flight.input);
  rush.gain.value = rollGain.gain.value = 0;
  let moving = false;
  let pace = 0;
  const impactGains = [ctx.createGain(), ctx.createGain()] as const;
  // The chase camera pulls back in proportion to blast size. Keep the scored
  // stereo blast at the player, while rubble and secondary cues stay in world space.
  for (const gain of impactGains) gain.connect(effects);

  function start(buffer: AudioBuffer, destination?: AudioNode, rate = 1, echo = false) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (echo) source.loopStart = 2.35;
    source.loop = echo || buffer === sounds.noise || buffer === sounds.roll;
    source.playbackRate.value = rate;
    if (destination) source.connect(destination);
    else voice = engineVoice(ctx, source, scene.flight.input);
    playing.add(source);
    source.onended = () => {
      source.disconnect();
      playing.delete(source);
      if (source === victoryBoom) victoryBoom = undefined;
    };
    source.start();
    return source;
  }

  function engine(throttle: number) {
    if (!voice && throttle > 0) start(sounds.noise);
    voice?.(throttle);
    const level = Math.max(0, 2 * throttle - 1) ** 2;
    if (level === rollLevel) return;
    roll ??= start(sounds.roll, rollGain, 0.91 + 0.21 * pace);
    const time = level > rollLevel ? ROLL.attackS : ROLL.releaseS;
    rollGain.gain.setTargetAtTime(level, ctx.currentTime, time);
    rollLevel = level;
  }

  function movement(speedMps: number) {
    const amount = Math.min(1, speedMps / AIR.fullMps);
    if (amount === pace) return;
    pace = amount;
    if (!moving && pace > 0) {
      start(sounds.noise, air, 1.18);
      moving = true;
    }
    const now = ctx.currentTime;
    roll?.playbackRate.setTargetAtTime(0.91 + 0.21 * pace, now, AIR.smoothS);
    air.frequency.setTargetAtTime(AIR.lowHz + (AIR.highHz - AIR.lowHz) * pace, now, AIR.smoothS);
    rush.gain.setTargetAtTime(AIR.gain * Math.sqrt(pace), now, AIR.smoothS);
  }

  function stopEffects(keepVictory = false) {
    approach.silence();
    for (const node of playing) {
      if (keepVictory && node === victoryBoom) continue;
      playing.delete(node);
      node.stop();
      node.disconnect();
    }
    if (!keepVictory) victoryBoom = undefined;
    voice = roll = undefined;
    moving = false;
    pace = rollLevel = 0;
    for (const param of [rush.gain, rollGain.gain]) {
      param.cancelScheduledValues?.(ctx.currentTime);
      param.value = 0;
    }
  }

  return {
    ctx,
    approach,
    levels(master: number, fx: number, weather: number) {
      output.gain.value = master;
      effects.gain.value = fx;
      ambience.gain.value = weather;
      if (!fx) stopEffects();
      if (!weather) outdoors.stop();
    },
    scene(camera: Camera, p: Point, speedMps: number) {
      scene.update(camera, p);
      movement(speedMps);
    },
    engine,
    environment: outdoors.update,
    launch(p: Point, rate: number) {
      scene.launch.move(p);
      scene.flight.move(p);
      start(sounds.ignition, scene.launch.input, rate);
    },
    impact(p: Point, water: boolean, rate: number, size = 0, vehicle = 0, victory = false) {
      scene.contact.move(p);
      engine(0);
      movement(0);
      if (water) {
        start(sounds.water, scene.contact.input, rate);
        return;
      }
      const [base, mid, full] = sounds.blasts[vehicle] ?? sounds.blasts[0]!;
      const upper = size > 0.5;
      const blend = upper ? 2 * size - 1 : 2 * size;
      const [a, b] = impactGains;
      a.gain.value = Math.cos((blend * Math.PI) / 2);
      b.gain.value = Math.sin((blend * Math.PI) / 2);
      if (blend < 1) start(upper ? mid : base, a, rate, vehicle >= 2);
      if (blend > 0) start(upper ? full : mid, b, rate, vehicle >= 2);
      // Pitch down a second copy through the same limited effects bus.
      if (victory) victoryBoom = start(full, effects, rate * 0.58);
    },
    propBurst: (masonry: boolean) => start(sounds.debris, scene.contact.input, masonry ? 0.79 : 1),
    crossing: () => start(sounds.crossing, scene.flight.input),
    collapse: (rate: number) => start(sounds.collapse, scene.contact.input, rate),
    // The listener still holds the live camera's last position during playback.
    replayCue: (cue: 'water' | 'collapse', rate: number) => start(sounds[cue], effects, rate),
    endFilm() {
      if (!victoryBoom) return;
      playing.delete(victoryBoom);
      victoryBoom.stop();
      victoryBoom.disconnect();
      victoryBoom = undefined;
    },
    silence(keepVictory = false) {
      outdoors.stop();
      stopEffects(keepVictory);
    },
  };
}
