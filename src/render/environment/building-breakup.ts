/** Rigid fracture cells shared by the campaign kit and the settlement kit. See course-art.md §3.1. */
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Quaternion, Vector3 } from 'three/webgpu';
import { clamp, createRng } from '@/core';

import { frontSpeed } from '@/sim/world/building-damage';
import { collapseWorld } from './collapse-world';
import { isHeadquartersGlass } from './headquarters-lights';
import { releaseDelay, releaseFor, tipDish, type CollapseSequence, type Release } from './signature-collapse';
export const SETTLED = 2.92;
export interface BuildingBreakup {
  geometry: BufferGeometry;
  dispose(): void;
  update(
    age: number,
    x: number,
    z: number,
    power?: number,
    radius?: number,
    y?: number,
    full?: boolean,
  ): void;
}
const up = new Vector3(0, 1, 0);
const unit = (x: number) => clamp(x, 0, 1);
const point = new Vector3(),
  rot = new Quaternion(),
  twist = new Quaternion();

// Small dense fragments carry more impulse. Large panels turn broadside and
// skid on the ground. Solve the fall once, so a paused frame and a seek agree.
export function fractureBody(
  centre: Vector3,
  half: Vector3,
  origin: Vector3,
  power: number,
  intensity: number,
  seed: number,
  delay: number,
  bed: number,
  loose = false,
  release?: Release,
) {
  const original = centre;
  const initial = release === 'reflector' ? new Quaternion() : undefined;
  if (initial) {
    centre = new Vector3();
    tipDish(original, 1, centre, initial);
  }
  const rng = createRng(seed);
  const dx = centre.x - origin.x,
    dz = centre.z - origin.z;
  const bearing = Math.atan2(dz, dx) + rng.range(-0.56, 0.56);
  const light = loose || half.length() < 1.3;
  const kick = power * (0.22 + 0.78 * intensity);
  const throwM = kick * rng.range(light ? 3.5 : 1.2, light ? 10 : 4.6);
  const slump = light ? 0 : rng.range(0.04, 0.15);
  let travelX = throwM * Math.cos(bearing) - centre.x * slump;
  let travelZ = throwM * Math.sin(bearing) - centre.z * slump;
  let speed = kick * rng.range(light ? 5 : 1, light ? 14 : 5);
  if (release === 'door') {
    travelX = Math.sign(centre.x) * rng.range(7, 11);
    travelZ = rng.range(15, 22);
    speed = rng.range(8, 12);
  } else if (release === 'roof') {
    travelX = -centre.x * 0.32;
    travelZ = -centre.z * 0.21;
    speed = -1.6;
  } else if (release === 'storey') {
    speed = -1.2;
  }
  // Match the rigid solver gravity and keep the last rebound inside the results clock.
  const g = 42;
  const duration = clamp(
    (speed + Math.sqrt(speed * speed + 2 * g * Math.max(0, centre.y - bed))) / g,
    0.33,
    release ? Math.max(0.33, Math.min(2.26, SETTLED - delay - 0.19)) : 2.26,
  );
  const sign = rng.next() > 0.5 ? 1 : -1;
  const narrow =
    half.x < half.y && half.x < half.z
      ? new Vector3(sign, 0, 0)
      : half.z < half.y
        ? new Vector3(0, 0, sign)
        : new Vector3(0, 1, 0);
  const flat = new Quaternion().setFromUnitVectors(narrow, up);
  const axis = new Vector3(-Math.sin(bearing), 0, Math.cos(bearing));
  const tilt = rng.range(-0.34, 0.34);
  flat.premultiply(new Quaternion().setFromAxisAngle(axis, tilt));
  const yaw = rng.range(-1.4, 1.4);
  const turns = light ? sign * 2 * Math.PI : 0;
  const bounce = clamp((g * duration - speed) * 0.015, 0.08, 0.68);
  const scorch = rng.range(0.34, 0.69);
  const position = centre.clone(),
    rotation = new Quaternion();
  return {
    position,
    rotation,
    shade: 1,
    delay,
    velocity: new Vector3(
      travelX * 1.32 + Math.cos(bearing) * 3,
      speed * 1.24,
      travelZ * 1.32 + Math.sin(bearing) * 3,
    ),
    omega: new Vector3(axis.x * sign * rng.range(1.8, 5), yaw * 1.3, axis.z * sign * rng.range(1.8, 5)),
    sample(time: number) {
      if (initial && time < delay) {
        tipDish(original, unit(time / delay), position, rotation);
        this.shade = 1;
        return;
      }
      const elapsed = Math.max(0, time - delay);
      const t = unit(elapsed / duration);
      const b = unit((elapsed - duration) / 0.19);
      const rebound = b * (1 - b) * 4;
      const slide = 0.88 * t * (1.35 - 0.35 * t) + 0.12 * b * (2 - b);
      const spin = t * (1.25 - 0.25 * t);
      if (initial) rotation.copy(initial);
      else rotation.identity();
      rotation
        .slerp(flat, spin)
        .premultiply(rot.setFromAxisAngle(up, yaw * slide))
        .premultiply(twist.setFromAxisAngle(axis, turns * spin + 0.12 * sign * rebound));
      // Exact support height of the oriented bounding box on its landing plane.
      point.copy(up).applyQuaternion(rot.copy(rotation).conjugate());
      const foot = Math.abs(point.x) * half.x + Math.abs(point.y) * half.y + Math.abs(point.z) * half.z;
      const y = centre.y + (bed + foot - centre.y) * t * t + speed * duration * t * (1 - t);
      position.set(
        centre.x + travelX * slide,
        Math.max(y, foot) + bounce * rebound,
        centre.z + travelZ * slide,
      );
      this.shade = 1 - scorch * unit(t * 1.7);
    },
  };
}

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

export function* prepareBreakup(
  source: BufferGeometry,
  hangar: boolean,
  headquarters = false,
  kind: 'course' | 'civilian' | 'vehicle' = 'course',
  simulate = true,
  sequence?: CollapseSequence,
): Generator<void, BuildingBreakup> {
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
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    if (i && i % 768 === 0) yield;
    const poly = [read(i), read(i + 1), read(i + 2)];
    const high = Math.max(poly[0]![1]!, poly[1]![1]!, poly[2]![1]!);
    // Every structure in the compound can fail. Leave runway paint and paved yards in place.
    const moving = vehicle || high > (civilian ? 0.09 : 0.24);
    if (civilian && moving && poly.some((v) => v[1]! < 0)) emit(cut(poly, 1, 0)[1]!, true);
    else emit(poly, moving);
  }
  const geometry = new BufferGeometry();
  const dynamic = (data: number[]) => new Float32BufferAttribute(data, 3).setUsage(DynamicDrawUsage);
  const position = dynamic(positions),
    direction = dynamic(normals),
    paint = dynamic(colors);
  // Preserve the source paint for the window overlay. Only its glass goes dark.
  const darkGlass = sequence === 'headquarters' ? new Uint8Array(position.count) : undefined;
  if (darkGlass) {
    for (let i = 0; i < paint.count; i++) {
      if (isHeadquartersGlass(paint.getX(i), paint.getY(i), paint.getZ(i))) darkGlass[i] = 1;
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', direction);
  if (color) geometry.setAttribute('color', paint);
  if (uv) geometry.setAttribute('uv', new Float32BufferAttribute(tex, 2));
  if (!source.boundingSphere) source.computeBoundingSphere();
  geometry.boundingSphere = source.boundingSphere!.clone();
  geometry.boundingSphere.radius += 35;
  const pieces = Array.from(cells, ([id, indices]) => {
    const min = new Vector3(Infinity, Infinity, Infinity),
      max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const i of indices) {
      point.fromArray(positions, i * 3);
      min.min(point);
      max.max(point);
    }
    const centre = min.clone().lerp(max, 0.5);
    return {
      indices,
      centre,
      half: max.sub(min).multiplyScalar(0.5),
      id,
      body: undefined as ReturnType<typeof fractureBody> | undefined,
    };
  });
  const origin = new Vector3(Infinity, 0, Infinity);
  let world: ReturnType<typeof collapseWorld>;
  let previous = -1,
    lastPower = 0,
    lastRadius = 0,
    lastFull = false;
  function update(age: number, x: number, z: number, power = 1, radius = 10, y = 0, full = true) {
    const time = Math.min(age, SETTLED);
    const changed =
      time < previous ||
      origin.x !== x ||
      origin.z !== z ||
      origin.y !== y ||
      lastPower !== power ||
      lastRadius !== radius ||
      lastFull !== full;
    if (!changed && previous === time) return;
    previous = time;
    if (changed) {
      world?.dispose();
      const directed = full ? sequence : undefined;
      world = !directed && simulate && time < 0.55 ? collapseWorld() : undefined;
      origin.set(x, y, z);
      lastPower = power;
      lastRadius = radius;
      lastFull = full;
      const surface = bounds.clampPoint(origin, new Vector3());
      const distance = surface.distanceTo(origin);
      const severity = unit(1 - distance / radius);
      const reach = full
        ? Math.max(radius, edge * 1.7)
        : Math.min(
            radius,
            edge * 0.72 +
              severity ** 2 * Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.64,
          );
      const hit = full ? origin : surface;
      for (const piece of pieces) {
        const { centre, half, id } = piece;
        const lateral = Math.hypot(centre.x - hit.x, centre.z - hit.z);
        const range = Math.hypot(lateral, 0.78 * (centre.y - hit.y));
        const impulse = (full ? 1 : severity) * unit(1 - range / (reach + edge));
        // An upper bay loses its bearing when the column directly below is severed.
        // A grazing strike can shear the near bay while the opposite wall still stands.
        // Adding the diagonal of a cell here used to erase the entire far wall of small homes.
        const unsupported = severity > 0.5 && centre.y > hit.y && lateral < reach * 0.85;
        const detached = full || unsupported || range < reach;
        const lag =
          (vehicle ? 0 : distance / frontSpeed(radius)) +
          Math.min(0.28, range / 210 + 0.0023 * Math.max(0, centre.y - y) + (unsupported ? 0.04 : 0));
        const bed = vehicle ? 0.08 : 0.12 + unit(centre.y / Math.max(1, bounds.max.y)) * (tall ? 1.9 : 0.78);
        const release = directed && releaseFor(directed, centre, half);
        const delay = release ? releaseDelay(release, centre, lag) : lag;
        piece.body = detached
          ? fractureBody(centre, half, origin, power, impulse, id * 1531 + 37, delay, bed, vehicle, release)
          : undefined;
      }
    }
    if (changed && world) {
      // Give broad slabs priority over window trim and loose fittings.
      for (const p of pieces.slice().sort((a, b) => b.half.lengthSq() - a.half.lengthSq()))
        if (p.body) world.add(p.body, p.half);
    }
    world?.advance(time);
    for (const { centre, body, indices } of pieces) {
      if (!body && !changed) continue;
      if (body && !world?.sample(body)) body.sample(time);
      for (const i of indices) {
        const j = i * 3;
        point.fromArray(positions, j);
        if (body) point.sub(centre).applyQuaternion(body.rotation).add(body.position);
        position.setXYZ(i, point.x, point.y, point.z);
        point.fromArray(normals, j);
        if (body) point.applyQuaternion(body.rotation);
        direction.setXYZ(i, point.x, point.y, point.z);
        if (color) {
          const s = (body?.shade ?? 1) * (full && darkGlass?.[i] ? 0.3 : 1);
          paint.setXYZ(i, colors[j]! * s, colors[j + 1]! * s, colors[j + 2]! * s);
        }
      }
    }
    position.needsUpdate = direction.needsUpdate = paint.needsUpdate = true;
  }
  return {
    geometry,
    update,
    dispose() {
      world?.dispose();
      world = undefined;
      geometry.dispose();
    },
  };
}
