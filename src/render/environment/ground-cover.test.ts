import { groundCoverFade } from './ground-cover';

// Spec: docs/specs/vegetation.md §3.5 (fade over the last part of the radius)
describe('groundCoverFade', () => {
  it('is 1 inside, 0 at and beyond the radius, smooth in between', () => {
    expect(groundCoverFade(0, 100, 0.3)).toBe(1);
    expect(groundCoverFade(70, 100, 0.3)).toBe(1);
    expect(groundCoverFade(85, 100, 0.3)).toBeCloseTo(0.5, 6);
    expect(groundCoverFade(100, 100, 0.3)).toBe(0);
    expect(groundCoverFade(150, 100, 0.3)).toBe(0);
  });
});
