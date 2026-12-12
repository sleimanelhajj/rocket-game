import { hexToLinearRgb, srgbToLinear } from './palette';

describe('palette colour conversion', () => {
  it('converts sRGB channel values to linear', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
  });

  it('converts hex colours to linear RGB triples', () => {
    const [r, g, b] = hexToLinearRgb(0xff8000);
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(srgbToLinear(128 / 255));
    expect(b).toBe(0);
  });
});
