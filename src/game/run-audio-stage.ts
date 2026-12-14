/** Listener and anchored outdoor voices. Spec: docs/specs/run-audio.md */
import { Vector3, type Camera } from 'three';

export type Point = Pick<Vector3, 'x' | 'y' | 'z'>;
const RANGE = { referenceM: 14, rolloff: 0.68, halfM: 48, lowHz: 1200, highHz: 16000 };
function setPosition(node: AudioListener | PannerNode, p: Point) {
  if (!node.positionX) return node.setPosition(p.x, p.y, p.z);
  node.positionX.value = p.x;
  node.positionY.value = p.y;
  node.positionZ.value = p.z;
}

function emitter(ctx: AudioContext, output: AudioNode) {
  const point = new Vector3();
  const pan = ctx.createPanner?.();
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.Q.value = -3;
  air.frequency.value = RANGE.highHz;
  if (pan) {
    pan.panningModel = 'equalpower';
    pan.distanceModel = 'inverse';
    pan.refDistance = RANGE.referenceM;
    pan.rolloffFactor = RANGE.rolloff;
    pan.connect(output);
  }
  air.connect(pan ?? output);
  let lastHz = 0;
  return {
    input: air,
    move(p: Point) {
      point.set(p.x, p.y, p.z);
      if (pan) setPosition(pan, point);
    },
    filter(eye: Vector3) {
      const hz = RANGE.lowHz + (RANGE.highHz - RANGE.lowHz) / (1 + point.distanceTo(eye) / RANGE.halfM);
      if (Math.abs(hz - lastHz) < 5) return;
      lastHz = hz;
      air.frequency.setTargetAtTime(hz, ctx.currentTime, 0.04);
    },
  };
}

export function stage(ctx: AudioContext, output: AudioNode) {
  const forward = new Vector3(),
    up = new Vector3();
  const launch = emitter(ctx, output);
  const flight = emitter(ctx, output);
  const contact = emitter(ctx, output);
  return {
    launch,
    flight,
    contact,
    update(camera: Camera, position: Point) {
      const listener = ctx.listener;
      if (listener) {
        setPosition(listener, camera.position);
        // The active camera is unparented. Its local Y includes the banking of the view.
        forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
        up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        if (listener.forwardX) {
          listener.forwardX.value = forward.x;
          listener.forwardY.value = forward.y;
          listener.forwardZ.value = forward.z;
          listener.upX.value = up.x;
          listener.upY.value = up.y;
          listener.upZ.value = up.z;
        } else listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      }
      flight.move(position);
      launch.filter(camera.position);
      flight.filter(camera.position);
      contact.filter(camera.position);
    },
  };
}

/** Allow concurrent cues without clipping. Keep the linear master volume after the ceiling. */
export function mixBus(ctx: AudioContext, output: GainNode) {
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

/** Two independently filtered beds share the existing noise buffer and master bus. */
export function outdoorMix(ctx: AudioContext, noise: AudioBuffer, output: AudioNode) {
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
          voice.playbackRate.value = type === 'lowpass' ? 0.72 : 1.13;
          voice.start();
        }
        if (amount === previous) return;
        previous = amount;
        gain.gain.setTargetAtTime(amount, ctx.currentTime, 0.24);
      },
      stop() {
        voice?.stop();
        voice?.disconnect();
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
      const t = ctx.currentTime;
      const gust = 1 + 0.2 * Math.sin(t * 1.41) + 0.12 * Math.sin(t * 0.64);
      wind.level((0.12 + 0.21 * Math.min(1, speed / 340)) * gust);
      rain.level(wet * 0.13);
    },
    stop() {
      wind.stop();
      rain.stop();
    },
  };
}
