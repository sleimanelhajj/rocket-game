import { canopyScale } from './vegetation-canopy';

it('reserves grove cards for high viewpoints, fading at altitude and in the outer kilometre', () => {
  expect(canopyScale(0, 180)).toBe(0);
  expect(canopyScale(0, 440)).toBeCloseTo(0.5);
  expect(canopyScale(0, 1400)).toBe(1);
  expect(canopyScale(3860, 1400)).toBeCloseTo(0.5);
  expect(canopyScale(4350, 1400)).toBe(0);
  expect(canopyScale(0, 6500)).toBe(0);
});
