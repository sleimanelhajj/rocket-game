import { createDistanceWorld } from './distance-world';
import { createSandboxWorld, createWorldFromHeightmap } from './sandbox-world';

it('preserves shoreline vertices and masks while sampling the visible triangles at the new scale', () => {
  const heights = new Float32Array([0, 10, 20, 5, 10, 15, 2, 12, 6]);
  const masks = { verticesPerSide: 3, flow: new Float32Array(9), deposit: new Float32Array(9) };
  const grid = { heights, cellsPerSide: 2, verticesPerSide: 3, halfExtentM: 10, cellSizeM: 10 };
  const pad = { x: 5, z: -7, heightM: 12, flatRadiusM: 2 };
  const base = createWorldFromHeightmap(
    {
      format: 'u16le',
      version: 1,
      verticesPerSide: 3,
      halfExtentM: 10,
      minHeightM: 0,
      maxHeightM: 20,
      seaLevelM: 4,
      launchPad: pad,
    },
    grid,
    masks,
  );
  const wide = createDistanceWorld(base);
  expect(wide.halfExtent).toBe(200);
  expect(wide.heightfield).toMatchObject({ cellSizeM: 200, halfExtentM: 200, verticesPerSide: 3 });
  expect(wide.heightfield.heights).toEqual(heights);
  expect(wide.masks).toBe(masks);
  expect(wide.launchPad).toEqual({ ...pad, x: 100, z: -140 });
  expect(wide.seaLevel).toBe(base.seaLevel);
  expect(grid.cellSizeM).toBe(10);
  expect(base.launchPad.x).toBe(5);
  expect(wide.groundHeightAt(-100, -100)).toBe(5);
  expect(base.groundHeightAt(-5, -5)).toBe(6.25);
  expect(wide.groundHeightAt(200, -200)).toBe(20);
  expect(wide.groundHeightAt(-4000, 400)).toBe(2);
});

it('uses the same scale and seed on the procedural fallback, preserving pad altitude', () => {
  const base = createSandboxWorld();
  const wide = createDistanceWorld(base);
  expect(wide.source).toBe('procedural');
  expect(wide.masks).toBeNull();
  expect(wide.seed).toBe(base.seed);
  expect(wide.groundHeightAt(wide.launchPad.x, wide.launchPad.z)).toBe(wide.launchPad.heightM);
  expect(wide.groundHeightAt(9600, -1200)).toBeGreaterThan(base.seaLevel);
  expect(wide.heightfield.interpolation).toBe('triangles');
});
