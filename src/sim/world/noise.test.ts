import { createNoise2D, fbm01 } from './noise';

describe('gradient noise', () => {
  it('is deterministic for the same seed', () => {
    const a = createNoise2D(42);
    const b = createNoise2D(42);
    for (let i = 0; i < 50; i++) {
      expect(a(i * 0.37, i * -0.71)).toBe(b(i * 0.37, i * -0.71));
    }
  });

  it('differs between seeds', () => {
    const a = createNoise2D(1);
    const b = createNoise2D(2);
    let diff = 0;
    for (let i = 0; i < 50; i++)
      diff += Math.abs(a(i * 0.37 + 0.1, i * 0.53 + 0.2) - b(i * 0.37 + 0.1, i * 0.53 + 0.2));
    expect(diff).toBeGreaterThan(0.5);
  });

  it('is zero at integer lattice points and stays within [-1, 1]', () => {
    const n = createNoise2D(7);
    expect(n(3, 5)).toBeCloseTo(0);
    for (let i = 0; i < 2000; i++) {
      const v = n(i * 0.123, i * 0.0789);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
  });

  it('fbm01 stays within [0, 1]', () => {
    const n = createNoise2D(9);
    const cfg = { octaves: 5, baseWavelengthM: 100, persistence: 0.5, lacunarity: 2 };
    for (let i = 0; i < 2000; i++) {
      const v = fbm01(n, i * 3.1, i * -1.7, cfg);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
