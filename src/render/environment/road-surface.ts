/** An open, terrain-conforming strip per approach. Spec: course-art.md §3. */
import {
  BufferGeometry,
  MaterialNode,
  MeshStandardNodeMaterial,
  type Scene,
  Texture,
  TextureLoader,
  Float32BufferAttribute,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three/webgpu';
import { float, materialNormal, materialRoughness, vec4 } from 'three/tsl';
import { wetPavement } from './wet-pavement';
import { roadWeather } from './wet-uniforms';
import { lerp } from '@/core';
import type { CourseTarget, RoadRoute } from '@/config/target-course';

/** Identical paint phase at the join on both approaches. */
export function roadTexture() {
  const map =
    typeof document === 'undefined'
      ? new Texture()
      : new TextureLoader().load(import.meta.env.BASE_URL + 'assets/textures/rural/lane-color.webp');
  map.wrapT = RepeatWrapping;
  map.anisotropy = 2;
  map.colorSpace = SRGBColorSpace;
  return map;
}

/** Follow the existing asynchronous road scans as they replace their fallback colours. */
export function roadMaterial(scene: Scene, kind: 'asphalt' | 'gravel', map?: Texture) {
  const color = map ? 0xffffff : kind === 'asphalt' ? 0x575852 : 0xb5a385;
  const material = new MeshStandardNodeMaterial({ map: map ?? null, color, roughness: map ? 0.97 : 1 });
  const wet = roadWeather(scene);
  if (wet) {
    // MaterialNode returns RGBA once the strip texture supplies the feathered edges.
    const albedo = vec4(new MaterialNode<'vec4'>(MaterialNode.COLOR));
    const pores = float(0.85).sub(materialRoughness).mul(0.14).add(float(0.12).sub(albedo.g).mul(0.23));
    wetPavement(material, wet, kind, albedo, materialRoughness, materialNormal, pores);
  }
  return material;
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
    const v = (row.distance - route.length) / 27;
    // The approaching curves bow in slightly and the narrowing rows meet at
    // an angle. Give both inner shoulders the same edge to avoid cracks or
    // coplanar overlap through the merge.
    function shoulder(side: number, y: number, u: number) {
      let x = row.x + side * dx;
      const z = row.z + side * dz;
      if (
        origin.road &&
        side === (valley ? -1 : 1) &&
        dx < 0 &&
        Math.abs(row.x - joinX) <= row.halfWidth + 1e-7
      ) {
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
