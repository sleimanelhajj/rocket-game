import { InputManager } from './input-manager';
import { emptyFrame, type DeviceFrame, type InputSource } from './types';
import { CONTROLS_CONFIG } from '@/config/controls';

class FakeSource implements InputSource {
  frame: DeviceFrame = emptyFrame();
  disposed = false;
  constructor(readonly id: string) {}
  read(): DeviceFrame {
    const f = this.frame;
    // emulate an edge-consuming adapter
    this.frame = { ...f, launch: false };
    return f;
  }
  dispose(): void {
    this.disposed = true;
  }
}

const DT = 1 / 60;

describe('InputManager', () => {
  it('starts at the configured initial throttle with neutral axes', () => {
    const m = new InputManager();
    expect(m.sample(DT)).toMatchObject({
      pitch: 0,
      yaw: 0,
      roll: 0,
      throttle: CONTROLS_CONFIG.initialThrottle,
    });
  });

  it('merges keyboard and touch sources (largest magnitude wins)', () => {
    const kb = new FakeSource('kb');
    const touch = new FakeSource('touch');
    kb.frame = { ...emptyFrame(), yaw: 1 };
    touch.frame = { ...emptyFrame(), yaw: -0.3, pitch: 0.7 };
    const s = new InputManager([kb, touch]).sample(DT);
    expect(s.yaw).toBe(1);
    expect(s.pitch).toBe(0.7);
  });

  it('ramps throttle across samples at the configured rate', () => {
    const kb = new FakeSource('kb');
    kb.frame = { ...emptyFrame(), throttleRate: -1 };
    const m = new InputManager([kb]);
    let s = m.sample(DT);
    for (let i = 1; i < 60; i++) s = m.sample(DT);
    expect(s.throttle).toBeCloseTo(1 - CONTROLS_CONFIG.throttleRatePerS, 5);
    for (let i = 0; i < 600; i++) s = m.sample(DT);
    expect(s.throttle).toBe(0);
  });

  it('reports launch once per press', () => {
    const kb = new FakeSource('kb');
    kb.frame = { ...emptyFrame(), launch: true };
    const m = new InputManager([kb]);
    expect(m.sample(DT).launch).toBe(true);
    expect(m.sample(DT).launch).toBe(false);
  });

  it('applies settings (invertY, sensitivity clamped to range)', () => {
    const kb = new FakeSource('kb');
    kb.frame = { ...emptyFrame(), pitch: 0.5 };
    const m = new InputManager([kb]);
    m.setSettings({ invertY: true, pitchSensitivity: 100 });
    expect(m.getSettings().pitchSensitivity).toBe(CONTROLS_CONFIG.sensitivityRange.max);
    expect(m.sample(DT).pitch).toBe(-1);
  });

  it('resets throttle and disposes sources', () => {
    const kb = new FakeSource('kb');
    const m = new InputManager([kb]);
    m.resetThrottle(0.2);
    expect(m.sample(DT).throttle).toBeCloseTo(0.2);
    m.remove(kb);
    m.add(kb);
    m.dispose();
    expect(kb.disposed).toBe(true);
  });
});

it('uses independent pitch, yaw and roll gains after merging and inverts pitch only', () => {
  const source = new FakeSource('stick');
  source.frame = { ...emptyFrame(), pitch: 0.4, yaw: 0.4, roll: -0.4 };
  const manager = new InputManager([source]);
  manager.setSettings({ pitchSensitivity: 0.5, yawSensitivity: 2, rollSensitivity: 1, invertY: true });
  expect(manager.sample(DT)).toMatchObject({ pitch: -0.2, yaw: 0.8, roll: -0.4 });
});

it('steps exactly once per press regardless of dt and lets the touch slider win', () => {
  const source = new FakeSource('trigger');
  const slider = new FakeSource('slider');
  const manager = new InputManager([source, slider], { settings: { throttleMode: 'steps' } });
  source.frame = { ...emptyFrame(), throttleRate: -0.5 };
  expect(manager.sample(DT).throttle).toBeCloseTo(0.9);
  expect(manager.sample(1).throttle).toBeCloseTo(0.9);
  source.frame = emptyFrame();
  manager.sample(DT);
  source.frame = { ...emptyFrame(), throttleRate: -1 };
  expect(manager.sample(DT).throttle).toBeCloseTo(0.8);
  slider.frame = { ...emptyFrame(), throttleSet: 0.4 };
  source.frame = { ...emptyFrame(), throttleRate: 1 };
  expect(manager.sample(DT).throttle).toBe(0.4);
  slider.frame = emptyFrame();
  expect(manager.sample(DT).throttle).toBe(0.4);
});
