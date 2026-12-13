/**
 * DOM adapters are tested against a plain EventTarget (available in Node), so no jsdom is needed.
 */
import { KeyboardSource } from './keyboard-source';
import { TouchSource } from './touch-source';
import { GamepadSource } from './gamepad-source';
import { InputManager } from '../input-manager';
import { CONTROLS_CONFIG } from '@/config/controls';
import type { GamepadLike } from '../mapping/gamepad-mapping';

const fire = (target: EventTarget, type: string, props: Record<string, unknown>): Event => {
  const e = new Event(type, { cancelable: true });
  Object.assign(e, props);
  target.dispatchEvent(e);
  return e;
};
const key = (t: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false) =>
  fire(t, type, { code, repeat });

describe('KeyboardSource', () => {
  it('maps held keys and prevents default for bound keys only', () => {
    const t = new EventTarget();
    const kb = new KeyboardSource(t);
    expect(key(t, 'keydown', 'KeyW').defaultPrevented).toBe(true);
    expect(key(t, 'keydown', 'KeyZ').defaultPrevented).toBe(false);
    expect(kb.read().pitch).toBe(1);
    key(t, 'keyup', 'KeyW');
    expect(kb.read().pitch).toBe(0);
  });

  it('launches once per Space press, ignoring auto-repeat and hold', () => {
    const t = new EventTarget();
    const m = new InputManager([new KeyboardSource(t)]);
    key(t, 'keydown', 'Space');
    expect(m.sample(1 / 60).launch).toBe(true);
    key(t, 'keydown', 'Space', true);
    expect(m.sample(1 / 60).launch).toBe(false);
    expect(m.sample(1 / 60).launch).toBe(false);
    key(t, 'keyup', 'Space');
    key(t, 'keydown', 'Space');
    key(t, 'keyup', 'Space');
    expect(m.sample(1 / 60).launch).toBe(true);
  });

  it('releases all keys on blur and detaches on dispose', () => {
    const t = new EventTarget();
    const kb = new KeyboardSource(t);
    key(t, 'keydown', 'KeyD');
    fire(t, 'blur', {});
    expect(kb.read().yaw).toBe(0);
    kb.dispose();
    key(t, 'keydown', 'KeyD');
    expect(kb.read().yaw).toBe(0);
  });
});

describe('TouchSource', () => {
  const W = 1000;
  const H = 500;
  const make = () => {
    const t = new EventTarget();
    const src = new TouchSource(t, { getViewport: () => ({ left: 0, top: 0, width: W, height: H }) });
    return { t, src };
  };
  const ptr = (t: EventTarget, type: string, id: number, x: number, y: number) =>
    fire(t, type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch' });
  const R = CONTROLS_CONFIG.touch.stickRadiusPx;

  it('bounds visible travel on compact screens and drops lost touches independently', () => {
    const t = new EventTarget();
    const src = new TouchSource(t, { getViewport: () => ({ left: 0, top: 0, width: 320, height: 740 }) });
    ptr(t, 'pointerdown', 1, 80, 400);
    ptr(t, 'pointerdown', 2, 302, 195);
    ptr(t, 'pointermove', 1, 240, 400);
    expect(src.getVisual().stick).toMatchObject({ knobX: 120, radius: 40 });
    ptr(t, 'pointermove', 1, 120, 400);
    expect(src.read().yaw).toBeCloseTo(1);
    ptr(t, 'lostpointercapture', 1, 120, 400);
    expect(src.read().yaw).toBe(0);
    expect(src.getVisual().throttleActive).toBe(true);
    src.dispose();
  });

  it('creates a floating stick where the finger lands and steers by drag', () => {
    const { t, src } = make();
    ptr(t, 'pointerdown', 1, 200, 400);
    ptr(t, 'pointermove', 1, 200 + R, 400 - R * 0.0001);
    const f = src.read();
    expect(f.yaw).toBeCloseTo(1, 2);
    expect(src.getVisual().stick).toMatchObject({ originX: 200, originY: 400 });
    ptr(t, 'pointerup', 1, 200 + R, 400);
    expect(src.read().yaw).toBe(0);
    expect(src.getVisual().stick).toBeNull();
  });

  it('sets throttle absolutely from the slider zone, holding after release', () => {
    const { t, src } = make();
    const z = CONTROLS_CONFIG.touch.zones.throttle;
    ptr(t, 'pointerdown', 2, 0.9 * W, z.y1 * H);
    expect(src.read().throttleSet).toBeCloseTo(0);
    ptr(t, 'pointermove', 2, 0.9 * W, z.y0 * H);
    expect(src.read().throttleSet).toBeCloseTo(1);
    ptr(t, 'pointerup', 2, 0.9 * W, z.y0 * H);
    expect(src.read().throttleSet).toBeNull();
  });

  it('handles multi-touch: stick and launch simultaneously, launch edge-triggered', () => {
    const { t, src } = make();
    ptr(t, 'pointerdown', 1, 100, 300);
    ptr(t, 'pointermove', 1, 100, 300 - R);
    ptr(t, 'pointerdown', 3, 0.7 * W, 0.9 * H);
    const f = src.read();
    expect(f.pitch).toBeCloseTo(1);
    expect(f.launch).toBe(true);
    expect(src.read().launch).toBe(false);
    expect(src.getVisual().launchPressed).toBe(true);
  });

  it('ignores pointers outside all zones and detaches on dispose', () => {
    const { t, src } = make();
    ptr(t, 'pointerdown', 4, 0.6 * W, 0.05 * H);
    expect(src.read()).toMatchObject({ pitch: 0, yaw: 0, launch: false, throttleSet: null });
    src.dispose();
    ptr(t, 'pointerdown', 5, 0.7 * W, 0.9 * H);
    expect(src.read().launch).toBe(false);
  });
});

describe('GamepadSource', () => {
  it('polls the provider and edge-triggers launch', () => {
    let a = 1;
    const padState = (): GamepadLike => ({
      axes: [0, -1, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 && a > 0, value: i === 0 ? a : 0 })),
    });
    const src = new GamepadSource({ getGamepads: () => [null, padState()] });
    const f = src.read();
    expect(f.pitch).toBeCloseTo(1);
    expect(f.launch).toBe(true);
    expect(src.read().launch).toBe(false);
    a = 0;
    src.read();
    a = 1;
    expect(src.read().launch).toBe(true);
  });

  it('returns an empty frame with no pad connected', () => {
    const src = new GamepadSource({ getGamepads: () => [] });
    expect(src.read()).toMatchObject({ pitch: 0, yaw: 0, launch: false });
  });
});

it('uses the configured keys and ignores shortcuts, pause and held repeats after switching context', () => {
  const target = new EventTarget();
  const source = new KeyboardSource(target, {
    ...CONTROLS_CONFIG.keyboard,
    pitchUp: ['KeyB'],
    launch: ['KeyL'],
  });
  expect(key(target, 'keydown', 'KeyW').defaultPrevented).toBe(false);
  expect(key(target, 'keydown', 'KeyP').defaultPrevented).toBe(false);
  key(target, 'keydown', 'KeyB', true);
  expect(source.read().pitch).toBe(0);
  key(target, 'keydown', 'KeyB');
  expect(source.read().pitch).toBe(1);
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    expect(fire(target, 'keydown', { code: 'KeyL', [modifier]: true }).defaultPrevented).toBe(false);
    expect(source.read().launch).toBe(false);
  }
  key(target, 'keydown', 'KeyL');
  expect(source.read().launch).toBe(true);
  key(target, 'keyup', 'KeyL');
  key(target, 'keydown', 'KeyL');
  fire(target, 'blur', {});
  expect(source.read().launch).toBe(false);
  source.dispose();
});

it('captures throttle taps between samples with step mode and does not repeat while held', () => {
  const t = new EventTarget();
  const manager = new InputManager([new KeyboardSource(t)], { settings: { throttleMode: 'steps' } });
  const tick = () => manager.sample(1 / 60).throttle;
  key(t, 'keydown', 'KeyF');
  key(t, 'keyup', 'KeyF');
  expect(tick()).toBeCloseTo(0.9);
  key(t, 'keydown', 'KeyF');
  expect(tick()).toBeCloseTo(0.8);
  key(t, 'keydown', 'KeyF', true);
  expect(tick()).toBeCloseTo(0.8);
  key(t, 'keyup', 'KeyF');
  key(t, 'keydown', 'KeyF');
  expect(tick()).toBeCloseTo(0.7);
  manager.dispose();
});

it('counts each gamepad trigger independently instead of stepping on release of an opposite trigger', () => {
  const held = new Set<number>();
  const gamepad = new GamepadSource({
    getGamepads: () => [
      {
        axes: [],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: held.has(i), value: Number(held.has(i)) })),
      },
    ],
  });
  const manager = new InputManager([gamepad], { settings: { throttleMode: 'steps' } });
  manager.resetThrottle(0.5);
  const tick = () => manager.sample(1 / 60).throttle;
  held.add(7);
  expect(tick()).toBeCloseTo(0.6);
  held.add(6);
  expect(tick()).toBeCloseTo(0.5);
  held.delete(6);
  expect(tick()).toBeCloseTo(0.5);
  held.delete(7);
  expect(tick()).toBeCloseTo(0.5);
  manager.dispose();
});
