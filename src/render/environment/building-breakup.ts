/** Animated pieces of the two Blender buildings. See docs/specs/course-art.md §3.1. */
import {
  BufferGeometry,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { clamp, createRng } from '@/core';

// Footprints in the exported sites, including eaves and trim. Everything below
// the first course of masonry is pavement, lane paint or gravel.
const PAVING = 0.09;
const SETTLED = 1.52;

export interface BuildingBreakup {
  geometry: BufferGeometry;
  update(age: number, x: number, z: number): void;
}

/** Split only long spans. The exported Blender triangles have flat colour and normals. */
export function* prepareBreakup(source: BufferGeometry, hangar: boolean): Generator<void, BuildingBreakup> {
  const extentX = hangar ? 41 : 20;
  const extentZ = hangar ? 25 : 15;
  const edge = hangar ? 10 : 5;
  const positions: number[] = [],
    normals: number[] = [],
    colours: number[] = [];
  const cells = new Map<number, number[]>();
  const points = source.getAttribute('position');
  const sourceNormal = source.getAttribute('normal');
  const colour = source.getAttribute('color');
  const index = source.index;

  function emit(a: Vector3, b: Vector3, c: Vector3, face: number, moving: boolean) {
    if (moving) {
      const ab = a.distanceToSquared(b),
        bc = b.distanceToSquared(c),
        ca = c.distanceToSquared(a);
      const span = Math.max(ab, bc, ca);
      if (span > edge * edge) {
        if (span === bc) [a, b, c] = [b, c, a];
        else if (span === ca) [a, b, c] = [c, a, b];
        const mid = a.clone().lerp(b, 0.5);
        emit(a, mid, c, face, true);
        emit(mid, b, c, face, true);
        return;
      }
      // Adjacent triangles move together. Bin by centroid in local space.
      const unit = 3 * edge * 0.64;
      const key =
        Math.floor((a.x + b.x + c.x) / unit) +
        64 * Math.floor((a.y + b.y + c.y) / unit) +
        4096 * Math.floor((a.z + b.z + c.z) / unit);
      const cell = cells.get(key) ?? [];
      const start = positions.length / 3;
      cell.push(start, start + 1, start + 2);
      cells.set(key, cell);
    }
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) {
      normals.push(sourceNormal.getX(face), sourceNormal.getY(face), sourceNormal.getZ(face));
      colours.push(colour.getX(face), colour.getY(face), colour.getZ(face));
    }
  }

  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const inside = (v: Vector3) => Math.abs(v.x) <= extentX && Math.abs(v.z) <= extentZ;
  for (let i = 0; i < (index?.count ?? points.count); i += 3) {
    // Yield between small batches so an approaching site can be prepared over
    // several ordinary frames. A late arrival can be consumed immediately.
    if (i > 0 && i % (256 * 3) === 0) yield;
    const face = index?.getX(i) ?? i;
    a.fromBufferAttribute(points, face);
    b.fromBufferAttribute(points, index?.getX(i + 1) ?? i + 1);
    c.fromBufferAttribute(points, index?.getX(i + 2) ?? i + 2);
    emit(a, b, c, face, inside(a) && inside(b) && inside(c) && Math.max(a.y, b.y, c.y) > PAVING);
  }
  const geometry = new BufferGeometry();
  const position = new Float32BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const normal = new Float32BufferAttribute(normals, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  const colourOut = new Float32BufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('color', colourOut);
  if (!source.boundingSphere) source.computeBoundingSphere();
  geometry.boundingSphere = source.boundingSphere!.clone();
  geometry.boundingSphere.radius += 35;

  const rng = createRng(hangar ? 78 : 36);
  const point = new Vector3();
  const pieces = Array.from(cells.values(), (indices) => {
    const start = new Vector3();
    for (const i of indices) start.add(point.fromArray(positions, i * 3));
    start.divideScalar(indices.length);
    const angle = Math.atan2(start.z, start.x) + rng.range(-0.85, 0.85);
    const light = rng.next() < 0.24;
    const travel = light ? rng.range(9, 17) : rng.range(1, 5);
    const collapse = light ? 0 : rng.range(0.18, 0.76);
    let dx = Math.cos(angle) * travel - collapse * start.x;
    let dz = Math.sin(angle) * travel - collapse * start.z;
    // Leave both parked aircraft clear under the open bays.
    if (hangar && Math.abs(start.z + dz - 5) < 21 && Math.abs(start.x + dx) < 36) {
      if (Math.abs(start.x) < 9) dx = clamp(start.x + dx, -1, 1) - start.x;
      else if (Math.abs(start.x) > 30) dx = Math.sign(start.x) * 36 - start.x;
      else dz = (start.z > 5 ? 26 : -16) - start.z;
    }
    return {
      indices,
      start,
      dx,
      dz,
      duration: rng.range(0.78, 1.1),
      lift: light ? rng.range(16, 29) : rng.range(5, 16),
      spin: new Vector3(rng.range(-5, 5), rng.range(-4, 4), rng.range(-6, 6)),
      shrink: light ? rng.range(0.52, 0.68) : rng.range(0.08, 0.22),
      scorch: rng.range(0.4, 0.77),
    };
  });

  const rotation = new Quaternion(),
    angles = new Euler();
  let previous = -1,
    originX = 0,
    originZ = 0;
  function update(age: number, x: number, z: number) {
    const time = Math.min(age, SETTLED);
    if (time === previous && (time === SETTLED || (originX === x && originZ === z))) return;
    previous = time;
    originX = x;
    originZ = z;
    for (const { indices, start, dx, dz, duration, lift, spin, shrink, scorch } of pieces) {
      const delay = Math.min(0.24, Math.hypot(start.x - x, start.z - z) / (hangar ? 330 : 148));
      const u = clamp((time - delay) / duration, 0, 1);
      const bounce = clamp((time - delay - duration) / 0.18, 0, 1);
      const drift = u * (2 - u);
      const crushed = 1 - 0.7 * u * u * u;
      const shade = 1 - scorch * drift;
      const y = start.y * (1 - u * u) + lift * u * (1 - u);
      rotation.setFromEuler(angles.set(spin.x * drift, spin.y * drift, spin.z * drift));
      let minY = Infinity;
      for (const i of indices) {
        point
          .fromArray(positions, i * 3)
          .sub(start)
          .applyQuaternion(rotation)
          .multiplyScalar(1 - shrink * u);
        point.y *= crushed;
        minY = Math.min(minY, y + point.y);
        position.setXYZ(i, start.x + dx * drift + point.x, y + point.y, start.z + dz * drift + point.z);
        point.fromArray(normals, i * 3).applyQuaternion(rotation);
        point.y /= crushed;
        point.normalize();
        normal.setXYZ(i, point.x, point.y, point.z);
        colourOut.setXYZ(
          i,
          colours[i * 3]! * shade,
          colours[i * 3 + 1]! * shade,
          colours[i * 3 + 2]! * shade,
        );
      }
      // Slide along the apron and come to rest after a small rebound.
      const shift = Math.max(0, PAVING - minY) + bounce * (1 - bounce) * 1.7;
      if (shift) for (const i of indices) position.setY(i, position.getY(i) + shift);
    }
    position.needsUpdate = normal.needsUpdate = colourOut.needsUpdate = true;
  }
  return { geometry, update };
}
