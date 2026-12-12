import { VEGETATION_CONFIG } from '@/config/vegetation';
import { windOffset } from './wind';

// Spec: docs/specs/vegetation.md §3.3 (CPU mirror of the shader formula)
const w = VEGETATION_CONFIG.wind;

describe('windOffset', () => {
  it('does not move vertices with zero sway weight', () => {
    for (const t of [0, 0.7, 3.1, 10]) expect(windOffset(w, 12, -40, 0, 0, t, w.treeAmpM)).toEqual([0, 0, 0]);
  });

  it('bends along the wind direction, bounded by the amplitude', () => {
    let max = 0;
    for (let t = 0; t < 20; t += 0.05) {
      const [x, y, z] = windOffset(w, 0, 0, 1, 0, t, w.treeAmpM);
      expect(y).toBe(0);
      expect(Math.abs(x * w.dirZ - z * w.dirX)).toBeLessThan(1e-9); // parallel to (dirX, dirZ)
      max = Math.max(max, Math.hypot(x, z));
    }
    expect(max).toBeGreaterThan(w.treeAmpM * 0.8);
    expect(max).toBeLessThanOrEqual(w.treeAmpM * 1.36);
  });

  it('puts trees at different places out of phase', () => {
    const a = windOffset(w, 0, 0, 1, 0, 2, w.treeAmpM)[0];
    const b = windOffset(w, 30, 17, 1, 0, 2, w.treeAmpM)[0];
    expect(Math.abs(a - b)).toBeGreaterThan(0.01);
  });

  it('adds a small flutter for leaf cards', () => {
    let max = 0;
    for (let t = 0; t < 5; t += 0.01) max = Math.max(max, Math.abs(windOffset(w, 0, 0, 0, 1, t, w.treeAmpM)[0]));
    expect(max).toBeGreaterThan(0);
    expect(max).toBeLessThanOrEqual(w.flutterAmpM + 1e-9);
  });
});
