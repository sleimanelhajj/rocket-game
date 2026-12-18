import { MeshBasicMaterial } from 'three/webgpu';
import { TERRAIN_LOD_CONFIG as cfg } from '@/config/terrain-lod';
import { TERRAIN_MATERIAL_CONFIG as layers } from '@/config/terrain-material';
import { createTerrainLod } from './terrain-lod-mesh';
import { createSmoothTerrainGeometry } from './terrain-material';
import type { TerrainRegion } from './terrain-smooth-geometry';
import type { Heightfield } from '@/sim/world/heightfield';

it.each([1, 2, 5])('patches terrain buffers, including skirts, at stride %i', (stride) => {
  const n = 101;
  const hf: Heightfield = {
    cellsPerSide: 100,
    verticesPerSide: n,
    halfExtentM: 500,
    cellSizeM: 10,
    heights: Float32Array.from({ length: n * n }, (_, i) => 51 + 32 * Math.sin(i * 0.42)),
  };
  const masks = {
    verticesPerSide: n,
    flow: new Float32Array(n * n).fill(0.92),
    deposit: new Float32Array(n * n),
  };
  const build = vi.fn((r: TerrainRegion, s: number, skirt: number) =>
    createSmoothTerrainGeometry(hf, s, 0, layers, r, skirt, masks),
  );
  const focus = { x: 0, y: 10, z: 0 };
  const lod = createTerrainLod(
    hf,
    0,
    build,
    new MeshBasicMaterial(),
    { finestStride: stride, errorRatio: 0 },
    focus,
    cfg,
    true,
  );
  const initial = build.mock.calls.length;
  const samples = [];
  for (let pass = 0; pass < 31; pass++) {
    for (let k = 0; k < n * n; k += 5) masks.deposit[k] = 0.01 * (pass + 1);
    const start = performance.now();
    lod.refreshSurface();
    lod.update(focus, 8000);
    samples.push(performance.now() - start);
  }
  if (process.env.TILE_TIMING)
    console.log({
      stride,
      initial,
      builds: build.mock.calls.length,
      median: samples.sort((a, b) => a - b)[15],
    });
  lod.refreshSurface();
  lod.update(focus, 8000);
  expect(initial).toBe(4);
  expect(build).toHaveBeenCalledTimes(initial);
  for (const [i, [region, step, skirt]] of build.mock.calls.entries()) {
    expect(step).toBe(stride);
    const expected = createSmoothTerrainGeometry(hf, step, 0, layers, region, skirt, masks);
    const actual = build.mock.results[i]!.value;
    for (const name of ['drainage', 'splat', 'position', 'normal']) {
      const attribute = actual.getAttribute(name);
      expect(attribute.version).toBe(name === 'drainage' || name === 'splat' ? 31 : 0);
      expect(
        Buffer.from(attribute.array.buffer).equals(Buffer.from(expected.getAttribute(name).array.buffer)),
      ).toBe(true);
    }
    expected.dispose();
  }
  lod.dispose();
});
