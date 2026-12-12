import { imageMeanLuma, meanLuma } from './texture-stats';

describe('meanLuma', () => {
  it('averages RGB of all pixels into [0,1], ignoring alpha', () => {
    expect(meanLuma([255, 255, 255, 0, 0, 0, 0, 255])).toBeCloseTo(0.5, 6);
    expect(meanLuma([51, 102, 153, 255])).toBeCloseTo(102 / 255, 6);
  });
  it('falls back to 0.5 for empty data or unreadable images', () => {
    expect(meanLuma([])).toBe(0.5);
    expect(imageMeanLuma(null)).toBe(0.5);
  });
});
