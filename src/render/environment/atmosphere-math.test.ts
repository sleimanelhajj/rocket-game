import { ATMOSPHERE_CONFIG as cfg } from '@/config/atmosphere';
import { atmosphereDetail, hazeFactor, sunColorForElevation } from './atmosphere-math';

describe('sunColorForElevation', () => {
  it('is warm near the horizon and whiter high up', () => {
    const low = sunColorForElevation(5, cfg);
    const high = sunColorForElevation(70, cfg);
    expect(low[2] / low[0]).toBeLessThan(high[2] / high[0]);
    expect(high[0]).toBeCloseTo(1, 2);
  });
  it('clamps outside the elevation range and stays in [0,1]', () => {
    expect(sunColorForElevation(-10, cfg)).toEqual(sunColorForElevation(cfg.lowElevationDeg, cfg));
    expect(sunColorForElevation(90, cfg)).toEqual(sunColorForElevation(cfg.highElevationDeg, cfg));
    for (const c of sunColorForElevation(38, cfg)) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });
  it('changes monotonically in blue', () => {
    let prev = -1;
    for (let e = 5; e <= 65; e += 5) {
      const b = sunColorForElevation(e, cfg)[2];
      expect(b).toBeGreaterThanOrEqual(prev);
      prev = b;
    }
  });
});

describe('hazeFactor', () => {
  const view = 3500;
  it('is 0 at the camera and grows with distance', () => {
    expect(hazeFactor(0, 10, 10, view, cfg)).toBeCloseTo(0, 9);
    expect(hazeFactor(500, 10, 10, view, cfg)).toBeLessThan(hazeFactor(1500, 10, 10, view, cfg));
  });
  it('is thinner higher up', () => {
    expect(hazeFactor(1500, 600, 600, view, cfg)).toBeLessThan(hazeFactor(1500, 10, 10, view, cfg));
  });
  it('reaches 1 at the view distance and never exceeds maxHaze before the fade', () => {
    expect(hazeFactor(view, 10, 10, view, cfg)).toBeCloseTo(1, 6);
    expect(hazeFactor(view * 0.7, 0, 0, view, cfg)).toBeLessThanOrEqual(cfg.maxHaze);
  });
  it('a lower density scale gives softer haze', () => {
    expect(hazeFactor(1500, 10, 10, view, cfg, 0.6)).toBeLessThan(hazeFactor(1500, 10, 10, view, cfg));
  });
  it('treats points below sea level as sea level', () => {
    expect(hazeFactor(800, -30, -30, view, cfg)).toBeCloseTo(hazeFactor(800, 0, 0, view, cfg), 9);
  });
});
it('separates valleys from ridgelines without obscuring nearby ground', () => {
  const enhanced = (h: number) =>
    hazeFactor(1500, h, h, 8000, cfg, 1, true) - hazeFactor(1500, h, h, 8000, cfg);
  expect(enhanced(0)).toBeGreaterThan(0.15);
  expect(enhanced(600)).toBeLessThan(0.001);
  expect(hazeFactor(0, 0, 0, 8000, cfg, 1, true)).toBe(0);
});
it('reserves the glare core for long view distances', () => {
  expect(atmosphereDetail('near')).toEqual({ valley: false, glare: false });
  expect(atmosphereDetail('medium')).toEqual({ valley: true, glare: false });
  expect(atmosphereDetail('far').glare).toBe(true);
  expect(atmosphereDetail('max').glare).toBe(true);
});
