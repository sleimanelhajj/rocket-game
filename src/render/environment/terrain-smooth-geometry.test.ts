import type { Heightfield } from '@/sim/world/heightfield';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { buildSmoothTerrainGeometryData } from './terrain-smooth-geometry';

function makeHf(cells: number, cellSizeM: number, f: (x: number, z: number) => number): Heightfield {
  const n = cells + 1;
  const half = (cells * cellSizeM) / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = f(-half + i * cellSizeM, -half + j * cellSizeM);
  return { cellsPerSide: cells, verticesPerSide: n, cellSizeM, halfExtentM: half, heights };
}
const opts = (stride = 1) => ({ stride, seaLevelM: 0, layers: TERRAIN_MATERIAL_CONFIG });

describe('buildSmoothTerrainGeometryData', () => {
  it('keeps the native normal and splat on shared vertices when the adjacent chunk changes LOD', () => {
    const field = makeHf(12, 10, (x, z) => 43 + x * 0.64 + 6 * Math.sin(x * 0.1 + z * 0.05));
    const fine = buildSmoothTerrainGeometryData(field, opts(1));
    const coarse = buildSmoothTerrainGeometryData(field, opts(4));
    for (let i = 0; i < coarse.vertexCount; i++) {
      const v = Math.floor(i / 4) * 4 * 13 + (i % 4) * 4;
      expect(coarse.normals.slice(i * 3, i * 3 + 3)).toEqual(fine.normals.slice(v * 3, v * 3 + 3));
      expect(coarse.splat.slice(i * 4, i * 4 + 4)).toEqual(fine.splat.slice(v * 4, v * 4 + 4));
    }
  });
  it('builds an indexed grid with 4 splat weights per vertex', () => {
    const hf = makeHf(8, 10, () => 50);
    const d = buildSmoothTerrainGeometryData(hf, opts(2));
    expect(d.vertexCount).toBe(25);
    expect(d.indices.length).toBe(4 * 4 * 6);
    expect(d.splat.length).toBe(25 * 4);
    for (let v = 0; v < d.vertexCount; v++) {
      const sum = d.splat[v * 4]! + d.splat[v * 4 + 1]! + d.splat[v * 4 + 2]! + d.splat[v * 4 + 3]!;
      expect(sum).toBeCloseTo(1, 5);
    }
  });

  it('matches heightfield heights at stride 1', () => {
    const hf = makeHf(4, 5, (x, z) => x * 0.3 + z * 0.1 + 20);
    const d = buildSmoothTerrainGeometryData(hf, opts());
    for (let k = 0; k < d.vertexCount; k++) expect(d.positions[k * 3 + 1]).toBeCloseTo(hf.heights[k]!, 5);
  });

  it('has up-facing normals on flat ground', () => {
    const d = buildSmoothTerrainGeometryData(makeHf(4, 10, () => 30), opts());
    for (let k = 0; k < d.vertexCount; k++) {
      expect(d.normals[k * 3]).toBeCloseTo(0);
      expect(d.normals[k * 3 + 1]).toBeCloseTo(1);
      expect(d.normals[k * 3 + 2]).toBeCloseTo(0);
    }
  });

  it('tilts normals against the slope (h = 0.5·x → n ∝ (−0.5, 1, 0))', () => {
    const d = buildSmoothTerrainGeometryData(makeHf(6, 10, (x) => 100 + 0.5 * x), opts());
    const k = 3 * 7 + 3; // centre vertex
    const len = Math.hypot(0.5, 1);
    expect(d.normals[k * 3]).toBeCloseTo(-0.5 / len, 4);
    expect(d.normals[k * 3 + 1]).toBeCloseTo(1 / len, 4);
    expect(d.normals[k * 3 + 2]).toBeCloseTo(0, 4);
  });

  it('winds triangles so they face up', () => {
    const d = buildSmoothTerrainGeometryData(makeHf(2, 10, () => 0), opts());
    const p = (i: number) => [d.positions[i * 3]!, d.positions[i * 3 + 1]!, d.positions[i * 3 + 2]!];
    for (let t = 0; t < d.indices.length; t += 3) {
      const [a, b, c] = [p(d.indices[t]!), p(d.indices[t + 1]!), p(d.indices[t + 2]!)];
      const ny = (b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!);
      expect(ny).toBeGreaterThan(0);
    }
  });

  it('marks steep slopes as rock and flat lowland as grass', () => {
    const d = buildSmoothTerrainGeometryData(makeHf(6, 10, (x) => (x < 0 ? 40 : 40 + 1.5 * x)), opts());
    const flat = 3 * 7 + 1;
    const steep = 3 * 7 + 5;
    expect(d.splat[flat * 4 + 1]).toBeGreaterThan(0.5); // grass
    expect(d.splat[steep * 4 + 2]).toBeGreaterThan(0.5); // rock
  });

  it('rejects strides that do not divide the grid', () => {
    expect(() => buildSmoothTerrainGeometryData(makeHf(6, 10, () => 0), opts(4))).toThrow();
  });

  it('applies erosion masks per vertex (riverbed → sand) when given', () => {
    const hf = makeHf(6, 10, () => 40);
    const n = 7;
    const flow = new Float32Array(n * n);
    const deposit = new Float32Array(n * n);
    const bed = 3 * n + 3;
    flow[bed] = 1;
    deposit[bed] = 1;
    const d = buildSmoothTerrainGeometryData(hf, { ...opts(), masks: { verticesPerSide: n, flow, deposit } });
    expect(d.splat[bed * 4]).toBeGreaterThan(0.5); // sand / gravel
    expect(d.splat[(bed + 1) * 4 + 1]).toBeCloseTo(1, 6); // neighbour still grass
  });
});
