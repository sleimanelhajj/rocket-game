import { createNoise2D, createGridNoise, fbm01 } from './noise';

describe('gradient noise', () => {
  it('shares axis work on a regular grid without changing a single sampled value', () => {
    const n = 27;
    const scalar = createNoise2D(39);
    const grid = createGridNoise(39, n, 200, -2300, 208200, 820);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        expect(grid(i, j)).toBe(scalar((i * 200 - 2300) / 820, (j * 200 + 208200) / 820));
      }
    }
  });

  it('preserves existing island gradients at signed and wrapped coordinates', () => {
    const sample = createNoise2D(212);
    expect(sample(-12.53, 4.1)).toBeCloseTo(0.2571505916917374, 12);
    expect(sample(0.45, 0.456)).toBeCloseTo(0.34171571725941813, 12);
    expect(sample(255.35, 1.59)).toBeCloseTo(0.3222351442385518, 12);
    expect(sample(-102.54, 1997.3)).toBeCloseTo(-0.3832480252219077, 12);
  });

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
