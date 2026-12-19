/** A single contact borrows the current visible batches. See civilian-scenery.md. */
import { InstancedMesh, Matrix4, LineSegments, Mesh, Vector3, type Scene } from 'three/webgpu';
import { STRUCTURE_BOXES } from '@/config/civilian-sites';
import { fullyBroken, frontSpeed } from '@/sim/world/building-damage';
import { clamp } from '@/core';
import type { FocusPoint } from './types';

import { prepareBreakup, SETTLED as SETTLE } from './building-breakup';
import { rubbleLayer } from './rubble-layer';
import { warmFracturePhysics } from './collapse-world';
import { treeAnimation } from './tree-strikes';
import { headquartersLights } from './headquarters-lights';
const MAX_FRAGMENTS = 8;
const VERTEX_BUDGET = 144_000;
const hub = new Vector3(0, 84, 5);
const PROP_FALL = (82 * Math.PI) / 180;
type Kind = 'grass' | 'building' | 'prop' | 'rock';
interface Instance {
  index: number;
  original: Matrix4;
  axis: Vector3;
  fraction: number;
  swapAt?: number;
}
interface Batch {
  mesh: InstancedMesh;
  kind: Kind;
  version: number;
  items: Instance[];
  grass: Float32Array;
  used: number;
}

const EMPTY = new Float32Array();
// Grass and hedge instances use yaw only. Store their height component directly
// so a large radius never needs thousands of Matrix4 and Vector3 allocations.
function collect(
  mesh: InstancedMesh,
  kind: Kind,
  at: FocusPoint,
  radius: number,
  grass: Float32Array = EMPTY,
): Batch {
  let used = 0;
  const matrix = new Matrix4(),
    offset = new Vector3();
  const items: Instance[] = [];
  const rotor = mesh.name === 'Rotor';
  const box = mesh.userData.box ?? STRUCTURE_BOXES[rotor ? 'Turbine' : mesh.name];
  const inverse = new Matrix4();
  const localPoint = new Vector3();
  const delta = new Vector3();
  mesh.updateWorldMatrix(true, false);
  localPoint.copy(at).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  const data = mesh.instanceMatrix.array;
  const limit = radius + (box ? Math.hypot(...box) : 0);
  for (let i = 0; i < mesh.count; i++) {
    if (kind === 'building' && mesh.userData.ruined?.has(i)) continue;
    const j = i * 16 + 12;
    offset.fromArray(data, j);
    if (rotor) offset.sub(hub);
    offset.sub(localPoint);
    if (offset.lengthSq() > limit * limit) continue;
    if (kind === 'grass') {
      if (used === grass.length) {
        const larger = new Float32Array(Math.max(96, used * 2));
        larger.set(grass);
        grass = larger;
      }
      grass[used++] = j - 7;
      grass[used++] = data[j - 7]!;
      grass[used++] = offset.length() / radius;
      continue;
    }
    mesh.getMatrixAt(i, matrix);
    let distance = offset.length();
    if (box) {
      if (rotor) delta.copy(offset).negate();
      else delta.copy(localPoint).applyMatrix4(inverse.copy(matrix).invert());
      distance = Math.hypot(
        Math.max(0, Math.abs(delta.x) - box[0] / 2),
        Math.max(0, -delta.y, delta.y - box[1]),
        Math.max(0, Math.abs(delta.z) - box[2] / 2),
      );
    }
    if (distance >= radius) continue;
    const axis = new Vector3(offset.z, 0, -offset.x);
    if (axis.lengthSq() === 0) axis.x = 1;
    items.push({ index: i, original: matrix.clone(), axis: axis.normalize(), fraction: distance / radius });
  }
  return { mesh, kind, items, grass, used, version: mesh.instanceMatrix.version };
}

// Utility wires have independent vertices per segment. Keep the surviving spans taut.
function downedLines(lines: LineSegments, at: FocusPoint, radius: number, power: number) {
  lines.updateWorldMatrix(true, false);
  const local = new Vector3().copy(at).applyMatrix4(lines.matrixWorld.clone().invert());
  const pos = lines.geometry.getAttribute('position');
  const p = new Vector3();
  const points: { i: number; y: number; drop: number }[] = [];
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const d = p.distanceTo(local);
    if (d < radius) points.push({ i, y: p.y, drop: 7.5 * clamp((1 - d / radius) * power * 2, 0, 1) });
  }
  if (!points.length) return;
  return (t: number) => {
    for (const { i, y, drop } of points) pos.setY(i, y - drop * t * t);
    pos.needsUpdate = true;
  };
}

export function createSceneryImpact(scene: Scene) {
  const trees = treeAnimation(scene);
  const batches: Batch[] = [];
  if (typeof window !== 'undefined') void warmFracturePhysics();
  const debris: { mesh: Mesh; dispose: () => void; update: (time: number) => void }[] = [];
  let rubble: ReturnType<ReturnType<typeof rubbleLayer>['build']>;
  const wires: ((t: number) => void)[] = [];
  const root = new Vector3(),
    matrix = new Matrix4();
  const centre = new Vector3(),
    rotated = new Vector3();
  let age = 0,
    strength = 1,
    reach = 0;

  function reset() {
    trees.reset();
    for (const { mesh, items, version, grass, used } of batches) {
      if (mesh.name === 'Rotor') delete mesh.userData.impacted;
      // A streaming refill owns the new slots.
      if (mesh.instanceMatrix.version !== version) continue;
      for (let i = 0; i < used; i += 3) mesh.instanceMatrix.array[grass[i]!] = grass[i + 1]!;
      for (const item of items) mesh.setMatrixAt(item.index, item.original);
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const { mesh, dispose } of debris) {
      mesh.removeFromParent();
      dispose();
    }
    rubble?.dispose();
    rubble = undefined;
    age = 0;
    reach = 0;
    for (const update of wires) update(0);
    batches.length = debris.length = wires.length = 0;
  }

  function start(at: FocusPoint, radius: number, power: number, directHouse?: number, directHQ?: number) {
    reset();
    strength = power;
    centre.copy(at);
    reach = radius;
    trees.start({ x: at.x, y: at.y, z: at.z, radius, power });
    scene.traverseVisible((node) => {
      if (node instanceof LineSegments && node.userData.impactKind === 'wires') {
        const update = downedLines(node, at, radius, power);
        if (update) wires.push(update);
        return;
      }
      if (!(node instanceof InstancedMesh) || !node.count) return;
      const kind = node.userData.impactKind;
      if (kind !== 'building' && kind !== 'grass' && kind !== 'rock' && kind !== 'prop') return;
      const batch = collect(node, kind, at, radius);
      if (batch.items.length || batch.used) {
        if (node.name === 'Rotor') node.userData.impacted = true;
        batches.push(batch);
      }
    });
    const close = batches
      .filter((b) => b.kind === 'building')
      .flatMap((batch) => {
        const hq = batch.mesh.userData.headquarters;
        return batch.items.map((item) => ({
          batch,
          item,
          headquarters: directHQ !== undefined && hq?.id === directHQ && hq.index === item.index,
        }));
      });
    close.sort(
      (a, b) => Number(b.headquarters) - Number(a.headquarters) || a.item.fraction - b.item.fraction,
    );
    let remaining = VERTEX_BUDGET;
    const layer = rubbleLayer();
    for (const { batch, item, headquarters } of close) {
      const source = batch.mesh.geometry;
      if (!source.boundingBox) source.computeBoundingBox();
      const size = source.boundingBox!.getSize(new Vector3());
      const [w, h, d] = batch.mesh.userData.box ??
        STRUCTURE_BOXES[batch.mesh.name] ?? [size.x, source.boundingBox!.max.y, size.z];
      const frame = new Matrix4().multiplyMatrices(batch.mesh.matrixWorld, item.original);
      const origin = centre.clone().applyMatrix4(frame.clone().invert());
      const full =
        headquarters ||
        (item.fraction < 0.36 &&
          batch.mesh.userData.safehouseIndex === item.index &&
          directHouse !== undefined &&
          batch.mesh.userData.safehouseId === directHouse) ||
        (batch.mesh.userData.partial === true && item.fraction < 0.12) ||
        fullyBroken(item.fraction, origin.y, [w, h, d], radius, power);
      const cost = source.index?.count ?? source.getAttribute('position').count;
      let detailed = false;
      if (debris.length < MAX_FRAGMENTS && cost <= remaining) {
        const task = prepareBreakup(
          source,
          false,
          false,
          'civilian',
          !headquarters && debris.length === 0,
          headquarters ? 'headquarters' : undefined,
        );
        let result = task.next();
        while (!result.done) result = task.next();
        const breakup = result.value;
        const n = breakup.geometry.getAttribute('position').count;
        if (n <= remaining || !debris.length) {
          remaining -= n;
          const mesh = new Mesh(breakup.geometry, batch.mesh.material);
          mesh.name = 'impact-fragments';
          mesh.visible = item.fraction === 0;
          mesh.matrixAutoUpdate = false;
          mesh.matrix.copy(frame);
          mesh.matrixWorldNeedsUpdate = true;
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          const lights = headquarters ? headquartersLights(mesh) : undefined;
          scene.add(mesh);
          debris.push({
            mesh,
            dispose() {
              lights?.dispose();
              breakup.dispose();
            },
            update: (time) => {
              mesh.visible = time >= (item.fraction * radius) / frontSpeed(radius);
              lights?.update(time);
              if (mesh.visible) breakup.update(time, origin.x, origin.z, power, radius, origin.y, full);
            },
          });
          detailed = true;
        } else breakup.dispose();
      }
      layer.add(frame, origin, w, h, d, power, detailed, full, radius);
      if (detailed || full) item.swapAt = (item.fraction * radius) / frontSpeed(radius);
    }
    rubble = layer.build();
    if (rubble) {
      rubble.update(0);
      scene.add(rubble.mesh);
    }
    for (const batch of batches) if (batch.kind === 'building') swapArrivals(batch);
  }

  function swapArrivals(batch: Batch) {
    let changed = false;
    for (const item of batch.items) {
      if (item.swapAt === undefined || age < item.swapAt) continue;
      batch.mesh.setMatrixAt(
        item.index,
        matrix.makeScale(0.0001, 0.0001, 0.0001).setPosition(root.setFromMatrixPosition(item.original)),
      );
      item.swapAt = undefined;
      changed = true;
    }
    if (changed) {
      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.version = batch.mesh.instanceMatrix.version;
    }
  }

  function apply(t: number) {
    trees.update(t);
    for (const batch of batches) {
      const { mesh, kind } = batch;
      if (mesh.instanceMatrix.version !== batch.version) {
        if (kind === 'building' || !mesh.parent) continue;
        Object.assign(batch, collect(mesh, kind, centre, reach, batch.grass));
      }
      if (kind === 'building') {
        swapArrivals(batch);
        continue;
      }
      const { items, grass, used } = batch;
      if (!used && !items.length) continue;
      for (let i = 0; i < used; i += 3) {
        const fraction = grass[i + 2]!;
        const f = clamp((t - 0.2 * fraction) / 0.8, 0, 1);
        const weight = clamp(strength * (1 - fraction) * 1.7, 0, 1);
        mesh.instanceMatrix.array[grass[i]!] = grass[i + 1]! * (1 - 0.96 * f * weight);
      }
      for (const { original, index, axis, fraction } of items) {
        const f = clamp((t - 0.2 * fraction) / 0.8, 0, 1);
        const weight = clamp(strength * (1 - fraction) * 1.7, 0, 1);
        root.setFromMatrixPosition(original);
        if (kind === 'rock' || mesh.name === 'ParkedCar') {
          const car = mesh.name === 'ParkedCar';
          const push = weight * strength;
          const travel = f * push * (car ? 3 : 1.4);
          root.x -= axis.z * travel;
          root.z += axis.x * travel;
          root.y += push * f * (1 - f) * (car ? 6 : 3);
          if (car) root.y += 0.65 * weight * f;
          matrix.makeRotationAxis(axis, f * push * (car ? 1.42 : 3.5)).multiply(original);
        } else {
          matrix.makeRotationAxis(axis, PROP_FALL * f * f * weight);
          if (mesh.name === 'Rotor') root.sub(hub).add(rotated.copy(hub).applyMatrix4(matrix));
          matrix.multiply(original);
        }
        mesh.setMatrixAt(index, matrix.setPosition(root));
      }
      mesh.instanceMatrix.needsUpdate = true;
      batch.version = mesh.instanceMatrix.version;
    }
    for (const update of wires) update(t);
    for (const piece of debris) piece.update(age);
    rubble?.update(age);
  }
  return {
    start,
    reset,
    get buildingDamaged() {
      return batches.some((b) => b.kind === 'building' && b.items.length > 0);
    },
    update(seconds: number) {
      if (!reach || seconds <= 0 || age >= SETTLE) return;
      age = Math.min(SETTLE, age + seconds);
      apply(Math.min(1, age / 1.26));
    },
  };
}
