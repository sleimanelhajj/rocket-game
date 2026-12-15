import { plumeFrame } from './plume-atlas';

it('holds a seeded clip through the entire shot without sampling its neighbour', () => {
  const clips = new Set<number>();
  for (let i = 0; i <= 100; i++) {
    const seed = i / 100;
    const first = plumeFrame(-1, seed);
    const clip = Math.floor(first / 64);
    clips.add(clip);
    expect(plumeFrame(0, seed)).toBe(first);
    const half = plumeFrame(0.5, seed);
    expect(half).toBeGreaterThan(first);
    expect(plumeFrame(2.5, seed)).toBeGreaterThan(half);
    expect(plumeFrame(0.5, seed)).toBe(half);
    expect(Math.ceil(plumeFrame(20, seed))).toBeLessThan((clip + 1) * 64);
  }
  expect(clips).toEqual(new Set([0, 1, 2, 3]));
});
