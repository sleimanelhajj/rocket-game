import { blendDetailNormal } from './detail-normal';

const len = (v: readonly number[]) => Math.hypot(v[0]!, v[1]!, v[2]!);

describe('blendDetailNormal', () => {
  it('leaves the normal unchanged when the detail map is flat', () => {
    const n = [0.3, 0.9, -0.2].map((c) => c / Math.hypot(0.3, 0.9, 0.2)) as [number, number, number];
    const out = blendDetailNormal(n, [0, 0, 1], 1);
    out.forEach((c, i) => expect(c).toBeCloseTo(n[i]!, 6));
  });
  it('returns unit vectors', () => {
    for (const t of [[0.5, 0.2, 0.84], [-0.7, 0.6, 0.38], [0.1, -0.9, 0.42]] as const) {
      expect(len(blendDetailNormal([0, 1, 0], t, 1.2))).toBeCloseTo(1, 6);
    }
  });
  it('tilts flat ground towards +X for a detail normal leaning to +U, and +Z for +V', () => {
    const u = blendDetailNormal([0, 1, 0], [0.4, 0, 0.92], 1);
    expect(u[0]).toBeGreaterThan(0.3);
    expect(u[2]).toBeCloseTo(0, 6);
    const v = blendDetailNormal([0, 1, 0], [0, 0.4, 0.92], 1);
    expect(v[2]).toBeGreaterThan(0.3);
  });
  it('strength 0 disables the detail', () => {
    const out = blendDetailNormal([0, 1, 0], [0.6, 0.6, 0.53], 0);
    expect(out[1]).toBeCloseTo(1, 6);
  });
});
