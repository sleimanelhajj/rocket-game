import { CLOUDS_CONFIG, cloudLookFor } from './clouds';

describe('cloudLookFor', () => {
  it('uses the configured look when clouds are on', () => {
    expect(cloudLookFor(true)).toEqual(CLOUDS_CONFIG.on);
    expect(cloudLookFor(true).coverage).toBeGreaterThan(0);
  });
  it('uses the rich look at the max view distance', () => {
    expect(cloudLookFor(true, 'max')).toEqual(CLOUDS_CONFIG.rich);
    expect(CLOUDS_CONFIG.rich.coverage).toBeGreaterThan(CLOUDS_CONFIG.on.coverage);
    expect(cloudLookFor(false, 'max').coverage).toBe(0);
  });
  it('turns coverage and density to 0 when off', () => {
    const off = cloudLookFor(false);
    expect(off.coverage).toBe(0);
    expect(off.density).toBe(0);
  });
});
