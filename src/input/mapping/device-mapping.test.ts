import { CONTROLS_CONFIG } from '@/config/controls';
import { mapKeyboard } from './keyboard-mapping';
import { gamepadLaunchHeld, mapGamepad, type GamepadLike } from './gamepad-mapping';
import { hitTestTouchZone, stickFromDrag, throttleFromSlider } from './touch-mapping';
import { mouseAim, stepMouseStick } from './mouse-mapping';
import { mapGyro } from './gyro-mapping';

const KB = CONTROLS_CONFIG.keyboard;

describe('mapKeyboard', () => {
  it('maps W/D/E to nose up, right yaw, right roll', () => {
    const f = mapKeyboard(new Set(['KeyW', 'KeyD', 'KeyE']), KB);
    expect(f).toMatchObject({ pitch: 1, yaw: 1, roll: 1, throttleRate: 0, throttleSet: null });
  });

  it('cancels opposite keys', () => {
    const f = mapKeyboard(new Set(['KeyW', 'KeyS', 'KeyA', 'ArrowRight']), KB);
    expect(f.pitch).toBe(0);
    expect(f.yaw).toBe(0);
  });

  it('maps throttle up/down keys to a rate and leaves B free', () => {
    expect(mapKeyboard(new Set(['ShiftLeft']), KB).throttleRate).toBe(1);
    expect(mapKeyboard(new Set(['KeyF']), KB).throttleRate).toBe(-1);
  });

  it('never reports launch (handled by an edge latch)', () => {
    expect(mapKeyboard(new Set(['Space']), KB).launch).toBe(false);
  });
});

const pad = (axes: number[], pressed: Record<number, number> = {}): GamepadLike => ({
  axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({
    pressed: (pressed[i] ?? 0) > 0.5,
    value: pressed[i] ?? 0,
  })),
});
const GP = CONTROLS_CONFIG.gamepad;

describe('mapGamepad', () => {
  it('ignores stick noise inside the dead zone', () => {
    const f = mapGamepad(pad([0.05, -0.1, 0.1, 0]), GP);
    expect(f.pitch).toBe(0);
    expect(f.yaw).toBe(0);
    expect(f.roll).toBe(0);
  });

  it('maps stick up to nose up and full right to yaw +1', () => {
    expect(mapGamepad(pad([0, -1, 0, 0]), GP).pitch).toBeCloseTo(1);
    expect(mapGamepad(pad([1, 0, 0, 0]), GP).yaw).toBeCloseTo(1);
    expect(mapGamepad(pad([0, 0, -1, 0]), GP).roll).toBeCloseTo(-1);
  });

  it('maps triggers to throttle rate', () => {
    expect(mapGamepad(pad([0, 0, 0, 0], { 7: 1 }), GP).throttleRate).toBeCloseTo(1);
    expect(mapGamepad(pad([0, 0, 0, 0], { 6: 1 }), GP).throttleRate).toBeCloseTo(-1);
  });

  it('reports launch button level separately', () => {
    expect(gamepadLaunchHeld(pad([0, 0], { 0: 1 }), GP)).toBe(true);
    expect(gamepadLaunchHeld(pad([0, 0]), GP)).toBe(false);
  });

  it('tolerates pads with missing axes/buttons', () => {
    const f = mapGamepad({ axes: [], buttons: [] }, GP);
    expect(f).toMatchObject({ pitch: 0, yaw: 0, roll: 0, throttleRate: 0 });
  });
});

const TOUCH = CONTROLS_CONFIG.touch;

describe('touch mapping', () => {
  it('hit-tests zones in normalized coordinates', () => {
    expect(hitTestTouchZone(0.2, 0.8, TOUCH.zones)).toBe('stick');
    expect(hitTestTouchZone(0.9, 0.4, TOUCH.zones)).toBe('throttle');
    expect(hitTestTouchZone(0.7, 0.9, TOUCH.zones)).toBeNull();
    expect(hitTestTouchZone(0.6, 0.1, TOUCH.zones)).toBeNull();
  });

  it('maps a drag up to nose up and right to yaw right, full at stick radius', () => {
    const up = stickFromDrag(0, -TOUCH.stickRadiusPx, TOUCH);
    expect(up.pitch).toBeCloseTo(1);
    expect(up.yaw).toBeCloseTo(0);
    const right = stickFromDrag(TOUCH.stickRadiusPx * 3, 0, TOUCH);
    expect(right.yaw).toBeCloseTo(1);
  });

  it('applies the touch dead zone', () => {
    const s = stickFromDrag(TOUCH.stickRadiusPx * 0.05, 0, TOUCH);
    expect(s.yaw).toBe(0);
  });

  it('maps slider position to throttle: top 1, bottom 0, clamped', () => {
    const z = TOUCH.zones.throttle;
    expect(throttleFromSlider(z.y0, z)).toBeCloseTo(1);
    expect(throttleFromSlider(z.y1, z)).toBeCloseTo(0);
    expect(throttleFromSlider((z.y0 + z.y1) / 2, z)).toBeCloseTo(0.5);
    expect(throttleFromSlider(2, z)).toBe(0);
  });
});

describe('stepMouseStick', () => {
  const cfg = CONTROLS_CONFIG.mouse;
  const bounds = { left: 20, top: 30, width: 1000, height: 600 };

  it('maps a pointer above canvas centre to nose up, with a neutral zone and adjustable gain', () => {
    expect(mouseAim(527, 323, bounds, cfg.sensitivity)).toEqual({ x: 0, y: 0 });
    expect(mouseAim(530, 320, bounds, cfg.sensitivity).x).toBeGreaterThan(0);
    const normal = mouseAim(520, 230, bounds, cfg.sensitivity);
    expect(normal.x).toBe(0);
    expect(normal.y).toBeGreaterThan(0);
    expect(normal.y).toBeLessThan(1);
    expect(mouseAim(520, 230, bounds, 2 * cfg.sensitivity).y).toBeCloseTo(1);
  });

  it('clamps to the unit disc', () => {
    const s = mouseAim(1000, 600, bounds, cfg.sensitivity);
    expect(Math.hypot(s.x, s.y)).toBeCloseTo(1);
  });

  it('recentres framerate-independently', () => {
    const centre = { x: 0, y: 0 };
    const one = stepMouseStick({ x: 1, y: 0 }, centre, 0.5);
    const half = stepMouseStick(stepMouseStick({ x: 1, y: 0 }, centre, 0.25), centre, 0.25);
    expect(one.x).toBeLessThan(1);
    expect(half.x).toBeCloseTo(one.x, 10);
  });
});

describe('mapGyro', () => {
  const cfg = { ...CONTROLS_CONFIG.gyro, enabled: true };
  it('is neutral at the calibrated orientation', () => {
    expect(mapGyro(40, 5, { beta: 40, gamma: 5 }, cfg)).toEqual({ pitch: 0, yaw: 0 });
  });

  it('reaches full deflection at maxTiltDeg and clamps', () => {
    const g = mapGyro(40 + 100, 5 + cfg.maxTiltDeg, { beta: 40, gamma: 5 }, cfg);
    expect(g.pitch).toBe(1);
    expect(g.yaw).toBeCloseTo(1);
  });
});

it('respects rebound gamepad directions and buttons, cancelling opposed buttons over stick input', () => {
  const custom = {
    ...GP,
    buttons: { ...GP.buttons, pitchDown: 5, yawLeft: 4, rollRight: 1, launch: 8, throttleDown: 0 },
  };
  const held = pad([0.5, -0.5, -1], { 5: 1, 4: 1, 1: 1, 8: 1, 0: 1 });
  expect(mapGamepad(held, custom)).toMatchObject({
    pitch: -1,
    yaw: -1,
    roll: 1,
    throttleRate: -1,
  });
  expect(gamepadLaunchHeld(held, custom)).toBe(true);
  expect(gamepadLaunchHeld(pad([], { 0: 1 }), custom)).toBe(false);
  expect(mapGamepad(pad([1, 0], { 4: 1, 15: 1 }), custom).yaw).toBe(0);
});
