import { mergeControls } from './merge';
import { emptyFrame, type DeviceFrame } from '../types';

import { CONTROLS_CONFIG } from '@/config/controls';
const settings = CONTROLS_CONFIG.defaultSettings;
const RATE = 0.5;
const frame = (p: Partial<DeviceFrame>): DeviceFrame => ({ ...emptyFrame(), ...p });

describe('mergeControls', () => {
  it.each(['hold', 'steps'] as const)('reaches exact throttle endpoints in %s mode', (throttleMode) => {
    const count = throttleMode === 'hold' ? 120 : 10;
    let throttle = 1;
    for (const direction of [-1, 1]) {
      const input = frame({ throttleRate: direction, throttleStep: direction });
      for (let i = 0; i < count; i++) {
        throttle = mergeControls([input], throttle, { ...settings, throttleMode }, RATE, 1 / 60).throttle;
      }
      expect(throttle).toBe(direction === -1 ? 0 : 1);
    }
    expect(mergeControls([frame({ throttleSet: 0.0001 })], 0, settings, RATE, 1 / 60).throttle).toBe(0.0001);
  });
  it('returns neutral axes and keeps throttle with no input', () => {
    const s = mergeControls([], 0.7, settings, RATE, 1 / 60);
    expect(s).toMatchObject({ pitch: 0, yaw: 0, roll: 0, throttle: 0.7, launch: false, boost: false });
  });

  it('picks the largest magnitude per axis (keyboard vs touch)', () => {
    const keyboard = frame({ pitch: 1, yaw: 0 });
    const touch = frame({ pitch: -0.4, yaw: -0.6 });
    const s = mergeControls([keyboard, touch], 1, settings, RATE, 0);
    expect(s.pitch).toBe(1);
    expect(s.yaw).toBe(-0.6);
  });

  it('keeps the earlier source on ties', () => {
    const s = mergeControls([frame({ roll: 0.5 }), frame({ roll: -0.5 })], 1, settings, RATE, 0);
    expect(s.roll).toBe(0.5);
  });

  it('inverts pitch only when invertY is set', () => {
    const s = mergeControls([frame({ pitch: 0.5, yaw: 0.5 })], 1, { ...settings, invertY: true }, RATE, 0);
    expect(s.pitch).toBe(-0.5);
    expect(s.yaw).toBe(0.5);
  });

  it('applies sensitivity and clamps axes to ±1', () => {
    const s = mergeControls(
      [frame({ pitch: 0.4, yaw: 0.8, roll: -0.9 })],
      1,
      { ...settings, pitchSensitivity: 2, yawSensitivity: 2, rollSensitivity: 2 },
      RATE,
      0,
    );
    expect(s.pitch).toBeCloseTo(0.8);
    expect(s.yaw).toBe(1);
    expect(s.roll).toBe(-1);
  });

  it('integrates throttle rate over dt and clamps to 0..1', () => {
    expect(mergeControls([frame({ throttleRate: -1 })], 1, settings, RATE, 0.5).throttle).toBeCloseTo(0.75);
    expect(mergeControls([frame({ throttleRate: 1 })], 0.9, settings, RATE, 1).throttle).toBe(1);
    expect(
      mergeControls([frame({ throttleRate: -1 }), frame({ throttleRate: -1 })], 0.1, settings, RATE, 1)
        .throttle,
    ).toBe(0);
  });

  it('lets an absolute throttle set (touch slider) beat rate input', () => {
    const s = mergeControls([frame({ throttleRate: 1 }), frame({ throttleSet: 0.3 })], 1, settings, RATE, 1);
    expect(s.throttle).toBeCloseTo(0.3);
  });

  it('ORs launch and boost across sources', () => {
    const s = mergeControls([frame({}), frame({ launch: true, boost: true })], 1, settings, RATE, 0);
    expect(s.launch).toBe(true);
    expect(s.boost).toBe(true);
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(mergeControls([], 1, settings, RATE, 0))).toBe(true);
  });
});
