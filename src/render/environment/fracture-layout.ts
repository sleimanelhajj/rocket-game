/** Immutable source cuts, independent of impact and physics. See city-view.md. */
import { type BufferGeometry, Vector3 } from 'three/webgpu';
import { clamp } from '@/core';
import type { CollapseSequence } from './signature-collapse';

// Position, normal, colour and atlas coordinates. Cutting with planes, rather
// than scattering individual faces, keeps window frames bonded to the walls.
type Vertex = number[];
function cut(poly: Vertex[], axis: number, plane: number) {
  const left: Vertex[] = [],
    right: Vertex[] = [];
  let a = poly.at(-1)!;
  for (const b of poly) {
    const da = a[axis]! - plane,
      db = b[axis]! - plane;
    if (da * db < 0) {
      const f = da / (da - db);
      const v = a.map((n, i) => n + (b[i]! - n) * f);
      v[axis] = plane;
      left.push(v);
      right.push(v);
    }
    if (db <= 0) left.push(b);
    if (db >= 0) right.push(b);
    a = b;
  }
  return [left, right];
}

export function* cutLayout(
  source: BufferGeometry,
  hangar: boolean,
  headquarters = false,
  kind: 'course' | 'civilian' | 'vehicle' = 'course',
  sequence?: CollapseSequence,
  incremental = false,
) {
  const vehicle = kind === 'vehicle',
    civilian = kind === 'civilian';
  if (!source.boundingBox) source.computeBoundingBox();
  const bounds = source.boundingBox!;
  const tall = civilian && bounds.max.y > 30;
  const edge = vehicle
    ? clamp(bounds.getSize(new Vector3()).length() / 9, 1.1, 3)
    : hangar
      ? 6
      : headquarters
        ? 4.4
        : tall
          ? 5.6
          : 3.8;
  const floor = sequence === 'headquarters' ? 4 : tall ? 4.1 : edge * 0.83;
  const steps = [edge, floor, edge];
  const pos = source.getAttribute('position'),
    normal = source.getAttribute('normal');
  const color = source.getAttribute('color'),
    uv = source.getAttribute('uv');
  const index = source.index;
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    tex: number[] = [];
  const cells = new Map<number, number[]>();
  function read(i: number) {
    const j = index?.getX(i) ?? i;
    return [
      pos.getX(j),
      pos.getY(j),
      pos.getZ(j),
      normal.getX(j),
      normal.getY(j),
      normal.getZ(j),
      color?.getX(j) ?? 1,
      color?.getY(j) ?? 1,
      color?.getZ(j) ?? 1,
      uv?.getX(j) ?? 0,
      uv?.getY(j) ?? 0,
    ];
  }
  function emit(poly: Vertex[], moving: boolean, axis = 0) {
    if (poly.length < 3) return;
    if (moving) {
      for (; axis < 3; axis++) {
        const step = steps[axis]!;
        let low = Infinity,
          high = -Infinity;
        for (const v of poly) {
          low = Math.min(low, v[axis]!);
          high = Math.max(high, v[axis]!);
        }
        // Keep short trim, sills and bolts whole even when crossing a cut.
        if (high - low < step * 0.7) continue;
        const plane = (Math.floor((low + 1e-4) / step) + 1) * step;
        if (plane < high - 1e-4) {
          const [left, right] = cut(poly, axis, plane);
          emit(left!, true, axis + 1);
          emit(right!, true, axis);
          return;
        }
      }
    }
    let list: number[] | undefined;
    if (moving) {
      let x = 0,
        y = 0,
        z = 0;
      for (const v of poly) {
        x += v[0]!;
        y += v[1]!;
        z += v[2]!;
      }
      const n = poly.length;
      const key =
        Math.floor(x / (n * edge)) + Math.floor(z / (n * edge)) * 512 + Math.floor(y / (n * floor)) * 262144;
      list = cells.get(key);
      if (!list) cells.set(key, (list = []));
    }
    for (let i = 1; i < poly.length - 1; i++) {
      for (const v of [poly[0]!, poly[i]!, poly[i + 1]!]) {
        if (list) list.push(positions.length / 3);
        positions.push(v[0]!, v[1]!, v[2]!);
        normals.push(v[3]!, v[4]!, v[5]!);
        colors.push(v[6]!, v[7]!, v[8]!);
        if (uv) tex.push(v[9]!, v[10]!);
      }
    }
  }
  const batch = incremental ? 192 : 768;
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    if (i && i % batch === 0) yield;
    const poly = [read(i), read(i + 1), read(i + 2)];
    const high = Math.max(poly[0]![1]!, poly[1]![1]!, poly[2]![1]!);
    // Every structure in the compound can fail. Leave runway paint and paved yards in place.
    const moving = vehicle || high > (civilian ? 0.09 : 0.24);
    if (civilian && moving && poly.some((v) => v[1]! < 0)) emit(cut(poly, 1, 0)[1]!, true);
    else emit(poly, moving);
  }
  const point = new Vector3();
  const pieces = [];
  for (const [id, indices] of cells) {
    if (incremental && pieces.length && pieces.length % 64 === 0) yield;
    const min = new Vector3(Infinity, Infinity, Infinity),
      max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const i of indices) {
      point.fromArray(positions, i * 3);
      min.min(point);
      max.max(point);
    }
    const centre = min.clone().lerp(max, 0.5);
    pieces.push({
      indices: incremental ? new Uint32Array(indices) : indices,
      centre,
      half: max.sub(min).multiplyScalar(0.5),
      id,
    });
  }
  const store = (values: number[]) => (incremental ? new Float64Array(values) : values);
  return {
    positions: store(positions),
    normals: store(normals),
    colors: store(colors),
    tex: store(tex),
    pieces,
    edge,
    tall,
    bounds,
    vehicle,
    color: !!color,
    uv: !!uv,
  };
}
export type FractureLayout = ReturnType<typeof cutLayout> extends Generator<void, infer T> ? T : never;
