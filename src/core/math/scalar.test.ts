import { clamp, lerp, moveTowards, inverseLerp } from './scalar';

describe('scalar math', () => {
  it('clamps', () => { expect(clamp(5, 0, 2)).toBe(2); expect(clamp(-1, 0, 2)).toBe(0); });
  it('lerps', () => expect(lerp(0, 10, 0.25)).toBe(2.5));
  it('inverse lerps and clamps to [0,1]', () => { expect(inverseLerp(0, 10, 5)).toBe(0.5); expect(inverseLerp(0, 10, 20)).toBe(1); });
  it('moves towards target without overshoot', () => {
    expect(moveTowards(0, 10, 3)).toBe(3);
    expect(moveTowards(9, 10, 3)).toBe(10);
    expect(moveTowards(10, 0, 4)).toBe(6);
  });
});
