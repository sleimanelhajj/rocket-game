import { aoFactor } from './post-processing';

// Spec: docs/specs/rocket-effects.md §2.3 (presenter: bloom + ambient occlusion)
describe('aoFactor', () => {
  it('keeps full light where GTAO sees no occlusion', () => {
    expect(aoFactor(1, 0.85)).toBe(1);
  });
  it('darkens occluded pixels by the strength', () => {
    expect(aoFactor(0, 0.85)).toBeCloseTo(0.15, 9);
    expect(aoFactor(0.5, 1)).toBeCloseTo(0.5, 9);
  });
  it('strength 0 = no effect', () => {
    expect(aoFactor(0.2, 0)).toBe(1);
  });
});
