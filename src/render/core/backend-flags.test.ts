import { shouldForceWebGL } from './backend-flags';

describe('shouldForceWebGL', () => {
  it('is true for ?webgl=1 and ?webgl=true', () => {
    expect(shouldForceWebGL('?webgl=1')).toBe(true);
    expect(shouldForceWebGL('?foo=2&webgl=true')).toBe(true);
  });

  it('is false when absent or disabled', () => {
    expect(shouldForceWebGL('')).toBe(false);
    expect(shouldForceWebGL('?webgl=0')).toBe(false);
    expect(shouldForceWebGL('?webgpu=1')).toBe(false);
  });
});
