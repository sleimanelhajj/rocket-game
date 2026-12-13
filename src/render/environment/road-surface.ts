/** An open, terrain-conforming strip per approach. Spec: course-art.md §3. */
import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three/webgpu';
import { createRng, lerp } from '@/core';
import type { CourseTarget, RoadRoute } from '@/config/target-course';

/** One repeating 16 × 12 m paint and gravel tile shared by both routes. */
export function roadTexture() {
  const width = 256,
    height = 128;
  const data = new Uint8ClampedArray(width * height * 4);
  const rng = createRng(283);
  for (let col = 0; col < width; col++) {
    const x = Math.abs((col + 0.5) / width - 0.5) * 16;
    const tyre = Math.abs(Math.abs(x - 3.1) - 1);
    const wear = Math.max(0, 1 - tyre * 1.7) * 9;
    for (let row = 0; row < height; row++) {
      const gravel = x > 6.6 + rng.range(-0.1, 0.1);
      const edge = Math.abs(x - 6) < 0.11;
      const dash = x < 0.14 && row < height * 0.45;
      const paint = (edge || dash) && rng.next() > 0.045;
      const tone = paint ? rng.range(178, 224) : gravel ? rng.range(111, 165) : rng.range(62, 79) - wear;
      const k = 4 * (row * width + col);
      data[k] = tone;
      data[k + 1] = tone + (paint ? (dash ? -44 : -3) : gravel ? -7 : 3);
      data[k + 2] = tone + (paint ? (dash ? -133 : -14) : gravel ? -26 : 5);
      data[k + 3] = 255;
    }
  }
  const map = new DataTexture(new Uint8Array(data.buffer), width, height);
  map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

interface Vertex {
  x: number;
  z: number;
  u: number;
  v: number;
  index: number;
}

const axes = [(p: Vertex) => p.x, (p: Vertex) => p.z, (p: Vertex) => p.x - p.z];

export function roadGeometry(
  origin: Pick<CourseTarget, 'x' | 'y' | 'z' | 'road'>,
  route: Pick<RoadRoute, 'rows' | 'length' | 'terrain'>,
) {
  const { terrain, rows } = route;
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function vertex(x: number, y: number, z: number, u: number, v: number): Vertex {
    const index = positions.length / 3;
    positions.push(x - origin.x, y - origin.y, z - origin.z);
    uv.push(u, v);
    return { x, z, u, v, index };
  }

  // A terrain cell boundary or diagonal can run through a row. Cut the strip
  // there so the pavement stays on both terrain planes, including the edges.
  function emit(polygon: Vertex[], startAxis = 0) {
    if (terrain) {
      const cell = terrain.cellSizeM;
      for (let axis = startAxis; axis < axes.length; axis++) {
        const coordinate = axes[axis]!;
        const values = polygon.map(coordinate);
        const line = cell * (1 + Math.floor((Math.min(...values) + 1e-7) / cell));
        if (line >= Math.max(...values) - 1e-7) continue;
        const lo: Vertex[] = [],
          hi: Vertex[] = [];
        let a = polygon.at(-1)!;
        for (const b of polygon) {
          const da = coordinate(a) - line,
            db = coordinate(b) - line;
          if (da * db < 0) {
            const f = da / (da - db);
            const x = lerp(a.x, b.x, f),
              z = lerp(a.z, b.z, f);
            const crossing = vertex(x, terrain.groundHeightAt(x, z), z, lerp(a.u, b.u, f), lerp(a.v, b.v, f));
            lo.push(crossing);
            hi.push(crossing);
          }
          if (db <= 0) lo.push(b);
          if (db >= 0) hi.push(b);
          a = b;
        }
        emit(lo, axis + 1);
        emit(hi, axis);
        return;
      }
    }
    for (let i = 2; i < polygon.length; i++) {
      indices.push(polygon[0]!.index, polygon[i - 1]!.index, polygon[i]!.index);
    }
  }

  let previous: Vertex[] | undefined;
  const valley = origin.road === 'valley';
  const end = rows.at(-1)!;
  const joinX = end.x + (valley ? end.halfWidth : -end.halfWidth);
  for (const row of rows) {
    const dx = row.halfWidth * Math.cos(row.yaw);
    const dz = -row.halfWidth * Math.sin(row.yaw);
    // Both approaches face -Z at the entrance. Each takes its own half of
    // the same texture at the gate, matching the phase of the centre dashes.
    const taper = origin.road ? (8 - row.halfWidth) / 5 : 0;
    const u0 = (valley ? 0.5 : 0.085) * taper;
    const u1 = 1 - (valley ? 0.085 : 0.5) * taper;
    const v = (row.distance - route.length) / 12;
    // The approaching curves bow in slightly and the narrowing rows meet at
    // an angle. Give both inner shoulders the same edge to avoid cracks or
    // coplanar overlap through the merge.
    function shoulder(side: number, y: number, u: number) {
      let x = row.x + side * dx;
      const z = row.z + side * dz;
      if (origin.road && side === (valley ? -1 : 1) && dx < 0 && Math.abs(row.x - joinX) <= row.halfWidth + 1e-7) {
        y = terrain?.groundHeightAt(joinX, z) ?? lerp(row.y, y, (joinX - row.x) / (x - row.x));
        x = joinX;
      }
      return vertex(x, y, z, u, v);
    }
    const current = [
      shoulder(-1, row.leftY, u0),
      vertex(row.x, row.y, row.z, (u0 + u1) / 2, v),
      shoulder(1, row.rightY, u1),
    ];
    if (previous) {
      for (let i = 0; i < 2; i++) emit([previous[i]!, current[i]!, current[i + 1]!, previous[i + 1]!]);
    }
    previous = current;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
