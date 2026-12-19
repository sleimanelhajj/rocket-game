import { TARGETS } from '@/config/target-course';
import { createSkyRoute, createRingCrossings, RING_REWARD } from './sky-rings';

const start = { x: 0, y: 3.6, z: 10400 };
const flat = { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 12000 };
it('leads toward every objective with open, ordered hoops above the landscape', () => {
  for (const goal of TARGETS) {
    const range = Math.hypot(goal.east, goal.north);
    const end = { x: goal.east, y: 0, z: start.z - goal.north };
    const route = createSkyRoute(start, end, flat);
    expect(route.rings.length).toBeGreaterThanOrEqual(2);
    expect(route.rings.length).toBeLessThanOrEqual(12);
    expect(route.dx).toBeCloseTo(goal.east / range);
    expect(route.dz).toBeCloseTo(-goal.north / range);
    let previous = 0;
    for (const g of route.rings) {
      expect(g.along).toBeGreaterThan(previous);
      expect(g.along).toBeLessThan(range * 0.94);
      expect(g.y - g.radius).toBeGreaterThan(0);
      previous = g.along;
    }
  }
});
it('allows no route for overlapping endpoints and clears water and rising ground', () => {
  expect(createSkyRoute(start, start, flat).rings).toHaveLength(0);
  const world = { ...flat, seaLevel: 90, groundHeightAt: (x: number) => x * 0.5 };
  for (const g of createSkyRoute(start, { ...start, x: 530 }, world).rings)
    expect(g.y - g.radius).toBeGreaterThan(Math.max(90, world.groundHeightAt(g.x)));
});
const origin = { x: 2, y: 4, z: 3 };
const route = {
  origin,
  dx: 0.6,
  dz: -0.8,
  rings: [
    { x: 8, y: 4, z: -5, radius: 2, along: 10 },
    { x: 14, y: 4, z: -13, radius: 2, along: 20 },
  ],
};
it('sweeps oblique planes at any frame speed, scoring each hoop once even after a loop', () => {
  const pass = createRingCrossings(route);
  expect(RING_REWARD).toBe(10);
  const end = { x: 20, y: 4, z: -21 };
  expect(pass(end, origin)).toBe(0);
  expect(pass(origin, end)).toBe(2);
  expect(pass(end, origin)).toBe(0);
  expect(pass(origin, end)).toBe(0);
});
it('never pays for proximity or a miss and leaves the next ring open', () => {
  const pass = createRingCrossings(route);
  expect(pass(origin, { ...origin, x: 7, z: -4 })).toBe(0);
  const first = { ...route.rings[0]!, y: 6.01 };
  expect(pass(origin, first)).toBe(0);
  expect(pass(first, route.rings[1]!)).toBe(1);
  expect(pass(route.rings[1]!, route.rings[1]!)).toBe(0);
});
it('uses the interpolated crossing, including an exact tick boundary', () => {
  const pass = createRingCrossings(route);
  expect(pass({ ...origin, y: -1 }, { ...route.rings[1]!, y: 9 })).toBe(1);
  const fresh = createRingCrossings(route);
  expect(fresh(origin, { ...route.rings[0]!, y: 6 })).toBe(1);
});
it('uses the flatter arc for the final vehicle without dropping the previous one early', () => {
  const goal = { x: 0, y: 0, z: 300 };
  const previous = createSkyRoute(start, goal, flat, 3);
  const final = createSkyRoute(start, goal, flat, 4);
  expect(previous.rings[6]!.y).toBeGreaterThan(final.rings[6]!.y + 300);
});
it('keeps the halo clear where a narrow ridge crosses the edge of a hoop', () => {
  const goal = { x: 0, y: 0, z: -100 };
  const ridge = { ...flat, groundHeightAt: (x: number) => Math.max(0, 2200 - Math.abs(x - 95) * 8) };
  const g = createSkyRoute(start, goal, ridge, 4).rings[9]!;
  expect(g.y - Math.sqrt((1.12 * g.radius) ** 2 - 95 ** 2)).toBeGreaterThan(ridge.groundHeightAt(95));
});
