import { applyDeadZone, applyExpo, applyRadialDeadZone, integrateThrottle } from './shaping';

describe('applyDeadZone', () => {
  it('maps input inside the dead zone to 0', () => {
    expect(applyDeadZone(0.1, 0.15)).toBe(0);
    expect(applyDeadZone(-0.14, 0.15)).toBe(0);
  });

  it('rescales so just outside the dead zone is near 0 and full deflection is 1', () => {
    expect(applyDeadZone(0.16, 0.15)).toBeCloseTo(0.01 / 0.85, 6);
    expect(applyDeadZone(1, 0.15)).toBeCloseTo(1);
    expect(applyDeadZone(-1, 0.15)).toBeCloseTo(-1);
  });

  it('clamps values beyond ±1', () => {
    expect(applyDeadZone(1.7, 0.1)).toBe(1);
    expect(applyDeadZone(-3, 0.1)).toBe(-1);
  });
});

describe('applyRadialDeadZone', () => {
  it('zeroes small stick deflections regardless of direction', () => {
    expect(applyRadialDeadZone(0.08, 0.08, 0.15)).toEqual({ x: 0, y: 0 });
  });

  it('preserves direction and limits magnitude to 1', () => {
    const { x, y } = applyRadialDeadZone(3, 4, 0.1);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(x / y).toBeCloseTo(3 / 4);
  });

  it('rescales magnitude outside the dead zone', () => {
    const { x, y } = applyRadialDeadZone(0, 0.575, 0.15);
    expect(x).toBe(0);
    expect(y).toBeCloseTo(0.5);
  });
});

describe('applyExpo', () => {
  it('is linear at expo 0 and keeps endpoints at any expo', () => {
    expect(applyExpo(0.5, 0)).toBeCloseTo(0.5);
    expect(applyExpo(1, 0.7)).toBeCloseTo(1);
    expect(applyExpo(-1, 0.7)).toBeCloseTo(-1);
  });

  it('softens small inputs', () => {
    expect(applyExpo(0.3, 0.5)).toBeLessThan(0.3);
  });
});

describe('integrateThrottle', () => {
  it('ramps at the configured rate', () => {
    expect(integrateThrottle(0, 1, 0.5, 0.5)).toBeCloseTo(0.25);
    expect(integrateThrottle(1, -1, 0.5, 1)).toBeCloseTo(0.5);
  });

  it('clamps to 0..1', () => {
    expect(integrateThrottle(0.9, 1, 0.5, 10)).toBe(1);
    expect(integrateThrottle(0.1, -1, 0.5, 10)).toBe(0);
  });

  it('clamps the rate command to ±1', () => {
    expect(integrateThrottle(0, 5, 0.5, 0.5)).toBeCloseTo(0.25);
  });
});
