import { controlStage, fuelSeconds, speedLimit, MAX_LEVEL, MACH_ONE } from './progression';

it('gives every level a distinct benefit and reaches the three-Mach arcade cap', () => {
  expect(MAX_LEVEL).toBe(40);
  expect(speedLimit(0)).toBe(42);
  expect(fuelSeconds(0)).toBe(4);
  for (let i = 1; i <= MAX_LEVEL; i++) {
    expect(speedLimit(i)).toBeGreaterThan(speedLimit(i - 1));
    expect(fuelSeconds(i)).toBeGreaterThan(fuelSeconds(i - 1));
  }
  expect(speedLimit(8)).toBe(87);
  expect(fuelSeconds(8)).toBeCloseTo(6.4);
  expect(fuelSeconds(40)).toBe(10);
  expect(MACH_ONE).toBe(340);
  expect(speedLimit(40)).toBe(3 * MACH_ONE);
});
it('maps the forty Controls levels onto four existing looks', () => {
  expect([0, 1, 13, 14, 27, 28, 40].map(controlStage)).toEqual([0, 1, 1, 2, 2, 3, 3]);
});
