import { sunDirection } from './sun-direction';

describe('sunDirection', () => {
  it('points straight up at 90° elevation', () => {
    const d = sunDirection(90, 0);
    expect(d.y).toBeCloseTo(1);
  });

  it('measures azimuth from +Z towards +X', () => {
    const z = sunDirection(0, 0);
    expect(z.z).toBeCloseTo(1);
    const x = sunDirection(0, 90);
    expect(x.x).toBeCloseTo(1);
  });

  it('returns a unit vector', () => {
    const d = sunDirection(38, 135);
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
    expect(d.y).toBeGreaterThan(0);
  });
});
