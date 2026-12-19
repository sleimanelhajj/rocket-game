import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { generateHeightfield, heightAtVertex, type Heightfield } from '@/sim/world/heightfield';
import { TERRAIN_PALETTE } from '../materials/palette';
import { buildTerrainGeometryData, classifyTerrainFace } from './terrain-geometry';
import { createTerrainGeometry } from './terrain-mesh';

const style = ENVIRONMENT_CONFIG.style;
const hf = generateHeightfield(ENVIRONMENT_CONFIG, ENVIRONMENT_CONFIG.seed);

it('shares Low vertices and preserves their normals and colours across LOD and skirts', () => {
  const region = { i0: 10, j0: 10, cells: 4 };
  const fine = createTerrainGeometry(hf, ENVIRONMENT_CONFIG, 1, region, 7);
  const coarse = createTerrainGeometry(hf, ENVIRONMENT_CONFIG, 2, region, 7);
  expect(fine.index?.count).toBe((16 + 16) * 6);
  expect(fine.getAttribute('position').count).toBe(25 + 16);
  expect(fine.hasAttribute('splat')).toBe(false);
  expect(fine.hasAttribute('drainage')).toBe(false);
  for (const name of ['color', 'normal']) {
    const a = fine.getAttribute(name).array;
    const b = coarse.getAttribute(name).array;
    // Centre of each grid, then first perimeter vertex and its skirt copy.
    expect(a.slice(36, 39)).toEqual(b.slice(12, 15));
    expect(a.slice(0, 3)).toEqual(a.slice(75, 78));
  }
  fine.dispose();
  coarse.dispose();
});

const build = (field: Heightfield, stride: number) =>
  buildTerrainGeometryData(field, {
    stride,
    seaLevelM: ENVIRONMENT_CONFIG.seaLevelM,
    style,
    palette: TERRAIN_PALETTE,
  });

describe('classifyTerrainFace', () => {
  it('picks seabed, sand, grass, rock and snow by height and slope', () => {
    expect(classifyTerrainFace(-5, 1, style)).toBe('seabed');
    expect(classifyTerrainFace(1, 1, style)).toBe('sand');
    expect(classifyTerrainFace(40, 0.95, style)).toBe('grass');
    expect(classifyTerrainFace(40, 0.5, style)).toBe('rock');
    expect(classifyTerrainFace(style.rockMinM + 1, 1, style)).toBe('rock');
    expect(classifyTerrainFace(style.snowMinM + 1, 0.3, style)).toBe('snow');
  });
});

describe('buildTerrainGeometryData', () => {
  it('produces 6 vertices per cell at stride 1 with heights from the heightfield', () => {
    const data = build(hf, 1);
    const n = hf.cellsPerSide;
    expect(data.vertexCount).toBe(n * n * 6);
    expect(data.triangleCount).toBe(n * n * 2);
    expect(data.positions.length).toBe(data.vertexCount * 3);
    expect(data.normals.length).toBe(data.vertexCount * 3);
    expect(data.colors.length).toBe(data.vertexCount * 3);

    // first vertex of every cell is grid vertex (i, j)
    for (const [i, j] of [
      [0, 0],
      [57, 13],
      [100, 100],
      [n - 1, n - 1],
    ] as const) {
      const v = (j * n + i) * 6;
      expect(data.positions[v * 3]).toBeCloseTo(-hf.halfExtentM + i * hf.cellSizeM, 4);
      expect(data.positions[v * 3 + 1]).toBeCloseTo(heightAtVertex(hf, i, j), 4);
      expect(data.positions[v * 3 + 2]).toBeCloseTo(-hf.halfExtentM + j * hf.cellSizeM, 4);
    }
  });

  it('every vertex lies on a heightfield grid vertex', () => {
    const data = build(hf, 2);
    for (let v = 0; v < data.vertexCount; v += 997) {
      const x = data.positions[v * 3] ?? NaN;
      const y = data.positions[v * 3 + 1] ?? NaN;
      const z = data.positions[v * 3 + 2] ?? NaN;
      const i = Math.round((x + hf.halfExtentM) / hf.cellSizeM);
      const j = Math.round((z + hf.halfExtentM) / hf.cellSizeM);
      expect(y).toBeCloseTo(heightAtVertex(hf, i, j), 4);
    }
  });

  it('reduces the cell count by stride²', () => {
    const data = build(hf, 4);
    expect(data.vertexCount).toBe((hf.cellsPerSide / 4) ** 2 * 6);
  });

  it('rejects a stride that does not divide the grid', () => {
    expect(() => build(hf, 3)).toThrow();
  });

  it('emits upward-facing unit normals and colours in [0, 1]', () => {
    // one assertion over all vertices (per-vertex expect() calls made this test time out under load)
    const data = build(hf, 4);
    const bad: number[] = [];
    for (let v = 0; v < data.vertexCount; v++) {
      const nx = data.normals[v * 3] ?? 0;
      const ny = data.normals[v * 3 + 1] ?? 0;
      const nz = data.normals[v * 3 + 2] ?? 0;
      if (Math.abs(Math.hypot(nx, ny, nz) - 1) > 1e-4 || ny <= 0) bad.push(v);
    }
    expect(bad).toEqual([]);
    expect(data.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
  });

  it('stays within the terrain triangle budgets of each tier', () => {
    // whole-map builder (procedural fallback): stride 1 / 4 on the fallback grid
    expect(build(hf, 1).triangleCount).toBeLessThanOrEqual(80_000);
    expect(build(hf, 4).triangleCount).toBeLessThanOrEqual(5_000);
  });
});
