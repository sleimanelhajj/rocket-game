import { buildMissileProfile } from './missile-profile';
import { MISSILE_VISUALS } from '@/config/missile-visuals';

describe('missile lathe profile', () => {
  const pts = buildMissileProfile(MISSILE_VISUALS);

  it('spans the configured length, centred on the origin (centre of mass)', () => {
    const ys = pts.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(MISSILE_VISUALS.lengthM);
    expect(Math.max(...ys) + Math.min(...ys)).toBeCloseTo(0);
  });

  it('ends at a closed nose tip (radius 0) and never exceeds body radius', () => {
    expect(pts[pts.length - 1]?.x).toBe(0);
    for (const p of pts) expect(p.x).toBeLessThanOrEqual(MISSILE_VISUALS.bodyRadiusM + 1e-9);
  });

  it('is monotonic from tail to nose (valid lathe input)', () => {
    for (let i = 1; i < pts.length; i++) expect(pts[i]!.y).toBeGreaterThanOrEqual(pts[i - 1]!.y);
  });
});
