import {
  crownWidth,
  alternateTree,
  dryGrass,
  treeTint,
  treeDesign,
  plantDesign,
  meadowPatch,
} from './vegetation-variation';

it('selects both tree designs repeatably regardless of placement order', () => {
  const points = Array.from({ length: 100 }, (_, i) => ({ x: 10 * i, z: 20 - i }));
  const picks = points.map(alternateTree);
  expect(picks.filter(Boolean).length).toBeGreaterThan(30);
  expect(picks.filter(Boolean).length).toBeLessThan(70);
  expect(points.reverse().map(alternateTree).reverse()).toEqual(picks);
});

it('varies tree proportions without changing them at the LOD boundary', () => {
  const widths = Array.from({ length: 40 }, (_, i) => crownWidth(i, 16));
  expect(Math.min(...widths)).toBeGreaterThanOrEqual(0.82);
  expect(Math.max(...widths)).toBeLessThanOrEqual(1.18);
  expect(new Set(widths).size).toBeGreaterThan(35);
  expect(crownWidth(3.2, 16.3)).toBe(widths[3]);
});
it('shifts tree colours between cool, neutral and warm', () => {
  expect(treeTint(0)).toEqual([1, 1, 1]);
  expect(treeTint(-1)).toEqual([0.84, 0.96, 1.12]);
  expect(treeTint(1)).toEqual([1.16, 1.04, 0.88]);
});

it('groups straw tufts into repeatable patches and leaves bushes alone', () => {
  const tuft = { kind: 'grass', x: 6, z: 6, shade: 0 } as const;
  expect(dryGrass(tuft)).toBe(true);
  expect(dryGrass({ ...tuft, x: 7 })).toBe(true);
  expect(dryGrass({ ...tuft, kind: 'bush' })).toBe(false);
  expect(dryGrass({ ...tuft, x: 0, z: 0 })).toBe(false);
});

it('grows six stable forms and a mixed understory across the highland course', () => {
  const trees = new Set<number>();
  const plants = new Set<string>();
  for (let i = 0; i < 4096; i++) {
    const point = { x: i * 3.7, y: 135, z: 51400 - i, scale: 1, yawRad: 0, shade: 0, keep: 1 };
    trees.add(treeDesign({ ...point, kind: 'pine' }, 0));
    plants.add(plantDesign({ ...point, kind: 'grass' }));
    plants.add(plantDesign({ ...point, kind: 'bush' }));
  }
  expect([...trees].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  expect(plants.size).toBe(14);
});

it('uses a bounded, spatially coherent meadow fade that does not follow the camera', () => {
  const line = Array.from({ length: 120 }, (_, i) => meadowPatch({ x: i, z: 51980 }));
  expect(Math.min(...line)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...line)).toBeLessThanOrEqual(1);
  expect(Math.max(...line) - Math.min(...line)).toBeGreaterThan(0.45);
  expect(meadowPatch({ x: 32, z: 51980 })).toBe(line[32]);
});
