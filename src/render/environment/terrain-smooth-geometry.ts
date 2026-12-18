/**
 * Pure builder for the textured terrain: indexed grid, smooth gradient normals, per-vertex splat weights.
 * Spec: docs/specs/terrain-material.md §2. (The flat, vertex-coloured builder in terrain-geometry.ts serves 'low'.)
 */
import type { TerrainMaterialConfig } from '@/config/terrain-material';
import { heightAtVertex, type Heightfield } from '@/sim/world/heightfield';
import type { TerrainMasks } from '@/sim/world/terrain-masks';
import { terrainLayerWeights, vertexJitter } from './terrain-layers';

/** Sub-grid to build: first cell (i0, j0) and cells per side (terrain-lod.md §2.6). */
export interface TerrainRegion {
  readonly i0: number;
  readonly j0: number;
  readonly cells: number;
}

export interface SmoothTerrainOptions {
  readonly stride: number;
  readonly seaLevelM: number;
  readonly layers: TerrainMaterialConfig;
  /** Default: the whole grid. */
  readonly region?: TerrainRegion;
  /** > 0 adds a crack-hiding skirt this deep around the region. */
  readonly skirtM?: number;
  /** Erosion masks (terrain-erosion.md §6); same grid as hf. */
  readonly masks?: TerrainMasks | null;
}

/** Perimeter vertex indices of an n×n vertex grid, counter-clockwise seen from above (+Y). */
export function perimeterLoop(n: number): number[] {
  const loop: number[] = [];
  for (let i = 0; i < n - 1; i++) loop.push(i); // z = min edge, +x
  for (let j = 0; j < n - 1; j++) loop.push(j * n + n - 1); // x = max edge, +z
  for (let i = n - 1; i > 0; i--) loop.push((n - 1) * n + i); // z = max edge, -x
  for (let j = n - 1; j > 0; j--) loop.push(j * n); // x = min edge, -z
  return loop;
}

/** Outward-facing skirt quad (top a,b; bottom a',b') as two triangles, winding checked against `out`. */
export function skirtQuad(
  pos: ArrayLike<number>,
  a: number,
  b: number,
  a2: number,
  b2: number,
  outX: number,
  outZ: number,
): [number, number, number, number, number, number] {
  // normal of (a, b, a2) — flip both triangles if it points inwards
  const ux = pos[b * 3]! - pos[a * 3]!;
  const uy = pos[b * 3 + 1]! - pos[a * 3 + 1]!;
  const uz = pos[b * 3 + 2]! - pos[a * 3 + 2]!;
  const vx = pos[a2 * 3]! - pos[a * 3]!;
  const vy = pos[a2 * 3 + 1]! - pos[a * 3 + 1]!;
  const vz = pos[a2 * 3 + 2]! - pos[a * 3 + 2]!;
  const nx = uy * vz - uz * vy;
  const nz = ux * vy - uy * vx;
  return nx * outX + nz * outZ >= 0 ? [a, b, a2, b, b2, a2] : [a, a2, b, b, a2, b2];
}

export interface SmoothTerrainGeometryData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** vec4 per vertex: sand, grass, rock, snow */
  readonly splat: Float32Array;
  /** Runoff and talus deposition, matching the retained geometry vertices. */
  readonly drainage: Float32Array;
  readonly indices: Uint32Array;
  readonly vertexCount: number;
  readonly triangleCount: number;
}

/** Central-difference gradient normal at grid vertex (i, j), sampled `step` vertices apart, clamped at edges. */
export function gradientNormal(hf: Heightfield, i: number, j: number, step: number): [number, number, number] {
  const last = hf.cellsPerSide;
  const i0 = Math.max(0, i - step);
  const i1 = Math.min(last, i + step);
  const j0 = Math.max(0, j - step);
  const j1 = Math.min(last, j + step);
  const dhdx = (heightAtVertex(hf, i1, j) - heightAtVertex(hf, i0, j)) / ((i1 - i0) * hf.cellSizeM);
  const dhdz = (heightAtVertex(hf, i, j1) - heightAtVertex(hf, i, j0)) / ((j1 - j0) * hf.cellSizeM);
  const len = Math.hypot(dhdx, 1, dhdz);
  return [-dhdx / len, 1 / len, -dhdz / len];
}

export function buildSmoothTerrainGeometryData(hf: Heightfield, opts: SmoothTerrainOptions): SmoothTerrainGeometryData {
  const s = opts.stride;
  const r = opts.region ?? { i0: 0, j0: 0, cells: hf.cellsPerSide };
  if (!Number.isInteger(s) || s < 1 || r.cells % s !== 0) {
    throw new Error(`terrain stride ${s} must be a positive integer dividing ${r.cells}`);
  }
  const cells = r.cells / s;
  const n = cells + 1;
  const gridVerts = n * n;
  const skirt = (opts.skirtM ?? 0) > 0;
  const loop = skirt ? perimeterLoop(n) : [];
  const vertexCount = gridVerts + loop.length;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const splat = new Float32Array(vertexCount * 4);
  const drainage = new Float32Array(vertexCount * 2);

  for (let vj = 0; vj < n; vj++) {
    for (let vi = 0; vi < n; vi++) {
      const i = r.i0 + vi * s;
      const j = r.j0 + vj * s;
      const k = vj * n + vi;
      const h = heightAtVertex(hf, i, j);
      positions.set([-hf.halfExtentM + i * hf.cellSizeM, h, -hf.halfExtentM + j * hf.cellSizeM], k * 3);
      // Use one native step even on coarse chunks. A retained vertex then has the same
      // illumination and surface weights on either side of every LOD transition.
      const nrm = gradientNormal(hf, i, j, 1);
      normals.set(nrm, k * 3);
      const m = opts.masks;
      const surface = m ? { flow: m.flow[j * hf.verticesPerSide + i] ?? 0, deposit: m.deposit[j * hf.verticesPerSide + i] ?? 0 } : undefined;
      if (surface) {
        drainage[k * 2] = surface.flow;
        drainage[k * 2 + 1] = surface.deposit;
      }
      splat.set(terrainLayerWeights(h - opts.seaLevelM, nrm[1], vertexJitter(i, j), opts.layers, surface), k * 4);
    }
  }

  const indices = new Uint32Array(cells * cells * 6 + loop.length * 6);
  let t = 0;
  for (let cj = 0; cj < cells; cj++) {
    for (let ci = 0; ci < cells; ci++) {
      const a = cj * n + ci;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.set([a, c, d, a, d, b], t); // same diagonal + winding as the flat builder
      t += 6;
    }
  }
  if (skirt) {
    // skirt ring: copies of the perimeter vertices, skirtM lower, same normal + splat
    loop.forEach((k, m) => {
      const d = gridVerts + m;
      positions.set([positions[k * 3]!, positions[k * 3 + 1]! - (opts.skirtM ?? 0), positions[k * 3 + 2]!], d * 3);
      normals.set(normals.subarray(k * 3, k * 3 + 3), d * 3);
      drainage.set(drainage.subarray(k * 2, k * 2 + 2), d * 2);
      splat.set(splat.subarray(k * 4, k * 4 + 4), d * 4);
    });
    const cx = positions[0]! + (positions[(n - 1) * 3]! - positions[0]!) / 2;
    const cz = positions[2]! + (positions[((n - 1) * n) * 3 + 2]! - positions[2]!) / 2;
    loop.forEach((a, m) => {
      const m2 = (m + 1) % loop.length;
      const b = loop[m2]!;
      const ox = (positions[a * 3]! + positions[b * 3]!) / 2 - cx;
      const oz = (positions[a * 3 + 2]! + positions[b * 3 + 2]!) / 2 - cz;
      indices.set(skirtQuad(positions, a, b, gridVerts + m, gridVerts + m2, ox, oz), t);
      t += 6;
    });
  }
  return { positions, normals, splat, drainage, indices, vertexCount, triangleCount: cells * cells * 2 + loop.length * 2 };
}
