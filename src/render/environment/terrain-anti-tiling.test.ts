import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { antiTileUv } from './terrain-anti-tiling';

// Spec: docs/specs/terrain-material.md rule 11 (CPU mirror of the shader's second sample)
const at = TERRAIN_MATERIAL_CONFIG.antiTiling;
const frac = (x: number) => x - Math.floor(x);

describe('antiTileUv', () => {
  it('maps the origin to the configured offset', () => {
    const [u, v] = antiTileUv(0, 0, at);
    expect(u).toBeCloseTo(at.offset[0], 9);
    expect(v).toBeCloseTo(at.offset[1], 9);
  });

  it('does not repeat with the base tile: one tile over lands elsewhere in the texture', () => {
    for (const [du, dv] of [[1, 0], [0, 1], [1, 1], [2, 0], [3, 2]] as const) {
      const a = antiTileUv(0.2, 0.3, at);
      const b = antiTileUv(0.2 + du, 0.3 + dv, at);
      const d = Math.hypot(frac(b[0] - a[0] + 0.5) - 0.5, frac(b[1] - a[1] + 0.5) - 0.5);
      expect(d).toBeGreaterThan(0.05);
    }
  });

  it('keeps texel size close to the base (no blurry or squashed copy)', () => {
    const a = antiTileUv(0, 0, at);
    const b = antiTileUv(1, 0, at);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    expect(len).toBeGreaterThan(0.7);
    expect(len).toBeLessThan(1.3);
  });

  it('is on for medium and above only', () => {
    expect(at.enabled).toEqual({ low: false, medium: true, high: true, ultra: true });
  });
});
