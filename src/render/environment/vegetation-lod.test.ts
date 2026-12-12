import { nearTreeBatches, splitByDistance } from './vegetation-lod';

// Spec: docs/specs/vegetation.md §3.1
const at = (x: number, z: number, y = 0) => ({ x, y, z, id: `${x},${z}` });

describe('splitByDistance', () => {
  it('puts instances within the distance in near, the rest in far', () => {
    const { near, far } = splitByDistance([at(0, 0), at(99, 0), at(0, 100), at(150, 150)], at(0, 0), 100);
    expect(near.map((p) => p.id)).toEqual(['0,0', '99,0', '0,100']);
    expect(far.map((p) => p.id)).toEqual(['150,150']);
  });

  it('includes altitude relative to the tree origin at the exact 3D boundary', () => {
    const trees = [at(1000, 1000, 20), at(1000, 1000, 19)];
    const { near, far } = splitByDistance(trees, at(1000, 1040, 50), 50);
    expect(near).toEqual(trees.slice(0, 1));
    expect(far).toEqual(trees.slice(1));
  });

  it('distance 0 sends everything to far (stand-ins only)', () => {
    expect(splitByDistance([at(0, 0)], at(0, 0), 0).near).toHaveLength(0);
  });
});

it('partitions a shifted grid once per tree including both outer edges', () => {
  const trees = [at(-110, 5), at(-10, 5), at(90, 5), at(-10, 105), at(-10, -95)];
  const batches = nearTreeBatches(trees, at(-10, 5), 100);
  expect(batches).toHaveLength(16);
  expect(batches.filter((cell) => cell.length)).toHaveLength(5);
  expect(batches.flat()).toHaveLength(trees.length);
  expect(new Set(batches.flat())).toEqual(new Set(trees));
});
