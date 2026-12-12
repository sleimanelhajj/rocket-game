import { OCEAN_CONFIG } from '@/config/ocean';
import { prepareWaves, waveHeightAt, waveNormalAt, waveSlopeAt } from './ocean-waves';

const waves = prepareWaves(OCEAN_CONFIG.waves, OCEAN_CONFIG.gravityMps2);

describe('ocean waves', () => {
  it('uses deep-water dispersion ω = √(g·k) and unit directions', () => {
    for (const w of waves) {
      expect(Math.hypot(w.dirX, w.dirZ)).toBeCloseTo(1, 9);
      expect(w.omega).toBeCloseTo(Math.sqrt(OCEAN_CONFIG.gravityMps2 * w.k), 9);
    }
    expect(waves[0]!.k).toBeCloseTo((2 * Math.PI) / OCEAN_CONFIG.waves[0]!.wavelengthM, 9);
  });
  it('is flat with no waves', () => {
    const n = waveNormalAt(12, -40, 3, []);
    expect(n).toEqual({ x: 0, y: 1, z: 0 });
  });
  it('returns unit normals that lean upward', () => {
    for (let k = 0; k < 50; k++) {
      const n = waveNormalAt(k * 7.3, k * -3.1, k * 0.4, waves);
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 9);
      expect(n.y).toBeGreaterThan(0.8);
    }
  });
  it('analytic slope matches the finite difference of the height sum', () => {
    const e = 1e-4;
    for (const [x, z, t] of [[3, 7, 1.2], [-50, 22, 9], [400, -310, 33]] as const) {
      const s = waveSlopeAt(x, z, t, waves);
      expect(s.dhdx).toBeCloseTo((waveHeightAt(x + e, z, t, waves) - waveHeightAt(x - e, z, t, waves)) / (2 * e), 5);
      expect(s.dhdz).toBeCloseTo((waveHeightAt(x, z + e, t, waves) - waveHeightAt(x, z - e, t, waves)) / (2 * e), 5);
    }
  });
});
