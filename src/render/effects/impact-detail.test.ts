import { impactDetail } from './impact-detail';
it('uses bounded spark counts and a short-lived ground wave', () => {
  expect(['low', 'medium', 'high', 'ultra'].map((t) => impactDetail(t as 'low', 0.15).sparks)).toEqual([
    0, 10, 22, 36,
  ]);
  expect(impactDetail('high', 0.3).radius).toBeGreaterThan(impactDetail('high', 0.1).radius);
  expect(impactDetail('high', 1.5).alpha).toBe(0);
});
