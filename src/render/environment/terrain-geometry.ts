import type { TerrainStyleConfig } from '@/config/environment';
import { heightAtVertex, type Heightfield } from '@/sim/world/heightfield';
import { hexToLinearRgb, type TerrainKind } from '../materials/palette';
import { perimeterLoop, skirtQuad, type TerrainRegion } from './terrain-smooth-geometry';

/**
 * Pure terrain mesh builder (no Three.js) — flat-shaded, non-indexed, 2 triangles per cell,
 * diagonal (i,j)→(i+s,j+s). Spec: docs/specs/environment-sandbox.md §2.2.
 */

export interface TerrainGeometryOptions {
  /** Sample every Nth grid vertex; must divide heightfield.cellsPerSide. */
  readonly stride: number;
  readonly seaLevelM: number;
  readonly style: TerrainStyleConfig;
  readonly palette: Readonly<Record<TerrainKind, number>>;
  /** Default: the whole grid (terrain-lod.md §2.6). */
  readonly region?: TerrainRegion;
  /** > 0 adds an outward-facing skirt this deep around the region. */
  readonly skirtM?: number;
}

export interface TerrainGeometryData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Linear RGB per vertex (same for the 3 vertices of a face). */
  readonly colors: Float32Array;
  readonly vertexCount: number;
  readonly triangleCount: number;
}

/** Face colour class from mean height above sea level and face normal Y. First match wins. */
export function classifyTerrainFace(
  heightAboveSeaM: number,
  normalY: number,
  style: TerrainStyleConfig,
): TerrainKind {
  if (heightAboveSeaM < 0) return 'seabed';
  if (heightAboveSeaM < style.sandMaxM) return 'sand';
  if (heightAboveSeaM >= style.snowMinM) return 'snow';
  if (normalY < style.rockSlopeNy || heightAboveSeaM >= style.rockMinM) return 'rock';
  return 'grass';
}

/** Deterministic hash → [-1, 1] for per-face colour jitter. */
function faceJitter(i: number, j: number, tri: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(tri + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

interface Writer {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  v: number;
}

type Vec3 = readonly [number, number, number];

/** Unit face normal of triangle (a, b, c) with counter-clockwise winding seen from the normal side. */
function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function writeFace(
  w: Writer,
  face: readonly [Vec3, Vec3, Vec3],
  normal: Vec3,
  rgb: Vec3,
  shade: number,
): void {
  for (const p of face) {
    const o = w.v * 3;
    w.positions.set(p, o);
    w.normals.set(normal, o);
    for (let c = 0; c < 3; c++) w.colors[o + c] = Math.min(1, Math.max(0, (rgb[c] ?? 0) * shade));
    w.v++;
  }
}

export function buildTerrainGeometryData(hf: Heightfield, opts: TerrainGeometryOptions): TerrainGeometryData {
  const s = opts.stride;
  const r = opts.region ?? { i0: 0, j0: 0, cells: hf.cellsPerSide };
  if (!Number.isInteger(s) || s < 1 || r.cells % s !== 0) {
    throw new Error(`terrain stride ${s} must be a positive integer dividing ${r.cells}`);
  }
  const cells = r.cells / s;
  const skirtM = opts.skirtM ?? 0;
  const loop = skirtM > 0 ? perimeterLoop(cells + 1) : [];
  const vertexCount = cells * cells * 6 + loop.length * 6;
  const data = {
    positions: new Float32Array(vertexCount * 3),
    normals: new Float32Array(vertexCount * 3),
    colors: new Float32Array(vertexCount * 3),
  };
  const p = opts.palette;
  const rgb: Record<TerrainKind, Vec3> = {
    seabed: hexToLinearRgb(p.seabed),
    sand: hexToLinearRgb(p.sand),
    grass: hexToLinearRgb(p.grass),
    rock: hexToLinearRgb(p.rock),
    snow: hexToLinearRgb(p.snow),
  };
  const w: Writer = { ...data, v: 0 };
  const pt = (i: number, j: number): Vec3 => [
    -hf.halfExtentM + i * hf.cellSizeM,
    heightAtVertex(hf, i, j),
    -hf.halfExtentM + j * hf.cellSizeM,
  ];
  const emit = (face: readonly [Vec3, Vec3, Vec3], jitter: number): void => {
    const n = faceNormal(...face);
    const meanH = (face[0][1] + face[1][1] + face[2][1]) / 3 - opts.seaLevelM;
    const kind = classifyTerrainFace(meanH, n[1], opts.style);
    writeFace(w, face, n, rgb[kind], 1 + jitter * opts.style.colorJitter);
  };

  for (let cj = 0; cj < cells; cj++) {
    for (let ci = 0; ci < cells; ci++) {
      const i = r.i0 + ci * s;
      const j = r.j0 + cj * s;
      const a = pt(i, j);
      const b = pt(i + s, j);
      const c = pt(i, j + s);
      const d = pt(i + s, j + s);
      emit([a, c, d], faceJitter(i, j, 0));
      emit([a, d, b], faceJitter(i, j, 1));
    }
  }
  if (loop.length) {
    // perimeter vertex k of the (cells+1)² grid → grid indices; skirt colour = ground at the edge
    const n = cells + 1;
    const gridPt = (k: number): Vec3 => pt(r.i0 + (k % n) * s, r.j0 + Math.floor(k / n) * s);
    const quad: number[] = [];
    const pos = new Float32Array(12);
    const c = (r.cells * hf.cellSizeM) / 2;
    const cx = -hf.halfExtentM + r.i0 * hf.cellSizeM + c;
    const cz = -hf.halfExtentM + r.j0 * hf.cellSizeM + c;
    loop.forEach((ka, m) => {
      const kb = loop[(m + 1) % loop.length]!;
      const a = gridPt(ka);
      const b = gridPt(kb);
      pos.set([...a, ...b, a[0], a[1] - skirtM, a[2], b[0], b[1] - skirtM, b[2]]);
      quad.length = 0;
      quad.push(...skirtQuad(pos, 0, 1, 2, 3, (a[0] + b[0]) / 2 - cx, (a[2] + b[2]) / 2 - cz));
      const corners: Vec3[] = [a, b, [a[0], a[1] - skirtM, a[2]], [b[0], b[1] - skirtM, b[2]]];
      const kind = classifyTerrainFace((a[1] + b[1]) / 2 - opts.seaLevelM, 1, opts.style);
      const up: Vec3 = [0, 1, 0];
      for (let f = 0; f < 2; f++) {
        const face = [corners[quad[f * 3]!]!, corners[quad[f * 3 + 1]!]!, corners[quad[f * 3 + 2]!]!] as const;
        writeFace(w, face, up, rgb[kind], 1);
      }
    });
  }
  return { ...data, vertexCount, triangleCount: vertexCount / 3 };
}
