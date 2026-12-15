import { batch, signal } from '@preact/signals';

const KEY = 'flight-study.finish.v1';
export const PAINTS = { Reference: '#1764ad', Copper: '#b45225', Jade: '#07766a', Graphite: '#3b4656' };
export type Finish = keyof typeof PAINTS;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const bound = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
function read(store?: Store): Finish {
  try {
    const v = store?.getItem(KEY);
    if (v && Object.hasOwn(PAINTS, v)) return v as Finish;
  } catch {
    /* private browsing */
  }
  return 'Reference';
}
export function localGravity(altitudeM: number) {
  return 9.80665 * (6371000 / (6371000 + altitudeM)) ** 2;
}
/** Ideal upward floor reaction per sample. A loose mass loses contact if the floor falls faster. */
export function scaleForce(kg: number, altitudeM: number, acceleration: number) {
  return kg * Math.max(0, localGravity(altitudeM) + acceleration);
}
export function createStudy(duration: number, store: Store | undefined = browserStorage()) {
  const focus = signal<'Full stack' | 'Capsule' | 'Booster'>('Full stack');
  const mode = signal<'home' | 'flight' | 'inspect'>('home');
  const time = signal(0),
    running = signal(false),
    rate = signal(8),
    paint = signal<Finish>(read(store));
  const yaw = signal(0),
    pitch = signal(0),
    distance = signal(1),
    mass = signal(1),
    lab = signal(false);
  function resetCamera() {
    batch(() => {
      yaw.value = pitch.value = 0;
      distance.value = 1;
      focus.value = 'Full stack';
    });
  }
  function seek(s: number) {
    batch(() => {
      running.value = false;
      time.value = bound(s, 0, duration);
    });
  }
  function home() {
    batch(() => {
      seek(0);
      resetCamera();
      mode.value = 'home';
      lab.value = false;
    });
  }
  function toggle() {
    batch(() => {
      if (time.peek() >= duration) time.value = 0;
      running.value = !running.peek();
    });
  }
  function start() {
    batch(() => {
      mode.value = 'flight';
      time.value = 0;
      running.value = true;
      resetCamera();
    });
  }
  function tick(dt: number) {
    if (!running.peek()) return;
    const next = time.peek() + rate.peek() * dt;
    if (next >= duration) seek(duration);
    else time.value = next;
  }
  function finish(name: Finish) {
    paint.value = name;
    try {
      store?.setItem(KEY, name);
    } catch {
      /* memory only */
    }
  }
  function orbit(x: number, y: number) {
    yaw.value -= x;
    pitch.value = bound(pitch.peek() + y, -0.72, 1.22);
  }
  function zoom(factor: number) {
    distance.value = bound(distance.peek() * factor, 0.42, 1.82);
  }
  return {
    mode,
    focus,
    time,
    running,
    rate,
    paint,
    mass,
    lab,
    yaw,
    pitch,
    distance,
    start,
    seek,
    home,
    toggle,
    tick,
    finish,
    orbit,
    zoom,
    resetCamera,
  };
}
export type Study = ReturnType<typeof createStudy>;
