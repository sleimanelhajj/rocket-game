/** Tree roots stay fixed across camera compaction, card swaps and career changes.
 * See docs/specs/civilian-scenery.md. All planting groups use translation only. */
import { InstancedMesh, Matrix4, Scene, Sphere, Vector3, type Object3D } from 'three/webgpu';
import type { TreeStrike } from '@/sim/world/building-damage';
import { clamp } from '@/core';

interface Fall {
  slot: number;
  upright: Matrix4;
  axis: Vector3;
  delay: number;
}

interface Trees {
  saved: readonly TreeStrike[];
  cells: Map<number, TreeStrike[]>;
  live?: TreeStrike;
  progress: number;
  moving: Map<InstancedMesh, { version: number; falls: Fall[] }>;
}

const scenes = new WeakMap<Scene, Trees>();
const settled = new WeakMap<InstancedMesh, Fall[]>();
const matrix = new Matrix4();
const root = new Vector3();
const arc = new Sphere();
const cell = (x: number) => Math.floor(x / 128);
// The island fits well inside 65536 cells along either axis.
const key = (i: number, j: number) => i * 65536 + j;

function state(scene: Scene): Trees {
  let trees = scenes.get(scene);
  if (!trees) {
    trees = { saved: [], cells: new Map(), progress: 0, moving: new Map() };
    scenes.set(scene, trees);
  }
  return trees;
}

function pose(mesh: InstancedMesh, fall: Fall, progress: number) {
  const { slot, upright, axis, delay } = fall;
  const f = clamp((progress - delay) / 0.8, 0, 1);
  root.setFromMatrixPosition(upright);
  matrix
    .makeRotationAxis(axis, (Math.PI / 2) * f * f)
    .multiply(upright)
    .setPosition(root);
  mesh.setMatrixAt(slot, matrix);
}

function contains(s: TreeStrike, x: number, y: number, z: number) {
  return (x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2 < s.radius ** 2;
}

// Only retain original transforms for affected slots. A refill supplies its own upright matrices.
function plant(trees: Trees, mesh: InstancedMesh, refill: boolean) {
  const previous = settled.get(mesh);
  const active = trees.moving.get(mesh);
  if (!refill) {
    if (previous) for (const f of previous) mesh.setMatrixAt(f.slot, f.upright);
    if (active) for (const f of active.falls) mesh.setMatrixAt(f.slot, f.upright);
  }
  settled.delete(mesh);
  trees.moving.delete(mesh);
  const { live, cells } = trees;
  let down: Fall[] | undefined;
  let moving: Fall[] | undefined;
  if (live || cells.size) {
    mesh.updateWorldMatrix(true, false);
    const offset = mesh.matrixWorld.elements;
    const data = mesh.instanceMatrix.array;
    for (let slot = 0; slot < mesh.count; slot++) {
      const i = slot * 16 + 12;
      const x = data[i]! + offset[12],
        y = data[i + 1]! + offset[13],
        z = data[i + 2]! + offset[14];
      let hit: TreeStrike | undefined;
      const candidates = cells.get(key(cell(x), cell(z)));
      if (candidates) {
        for (const s of candidates) {
          if (contains(s, x, y, z)) {
            hit = s;
            break;
          }
        }
      }
      const strike = hit ?? live;
      if (!strike || (!hit && !contains(strike, x, y, z))) continue;
      const axis = new Vector3(z - strike.z, 0, strike.x - x);
      if (!axis.lengthSq()) axis.x = 1;
      const delay = (0.2 * Math.hypot(x - strike.x, y - strike.y, z - strike.z)) / strike.radius;
      const fall = { slot, upright: new Matrix4().fromArray(data, slot * 16), axis: axis.normalize(), delay };
      // Enclose the sweep once, preserving scatter's wind margin. No per-frame batch bounds scan.
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      const part = mesh.geometry.boundingSphere!;
      arc.center.setFromMatrixPosition(fall.upright);
      arc.radius = (part.radius + part.center.length()) * fall.upright.getMaxScaleOnAxis();
      mesh.boundingSphere!.union(arc);
      if (hit) (down ??= []).push(fall);
      else (moving ??= []).push(fall);
      pose(mesh, fall, hit ? 1 : trees.progress);
    }
  }
  if (down) settled.set(mesh, down);
  if (!refill && (previous || active || down || moving)) mesh.instanceMatrix.needsUpdate = true;
  if (moving) trees.moving.set(mesh, { version: mesh.instanceMatrix.version, falls: moving });
}

function refresh(scene: Scene, trees: Trees) {
  scene.traverse((node) => {
    if (node instanceof InstancedMesh && node.userData.impactKind === 'tree') plant(trees, node, false);
  });
}

export function setTreeStrikes(scene: Scene, strikes: readonly TreeStrike[]) {
  const trees = state(scene);
  if (trees.saved === strikes) return;
  const changed = trees.saved.length || strikes.length;
  trees.saved = strikes;
  if (!changed) return;
  trees.cells.clear();
  for (const strike of strikes) {
    const { x, z, radius } = strike;
    for (let i = cell(x - radius); i <= cell(x + radius); i++) {
      for (let j = cell(z - radius); j <= cell(z + radius); j++) {
        const id = key(i, j);
        const bucket = trees.cells.get(id);
        if (bucket) bucket.push(strike);
        else trees.cells.set(id, [strike]);
      }
    }
  }
  refresh(scene, trees);
}

/** Call after the upright instance buffer has been filled and attached. */
export function plantTrees(mesh: InstancedMesh) {
  let parent: Object3D = mesh;
  while (parent.parent) parent = parent.parent;
  if (!(parent instanceof Scene)) return;
  const trees = scenes.get(parent);
  if (trees && (trees.live || trees.cells.size)) plant(trees, mesh, true);
}

export function treeAnimation(scene: Scene) {
  const trees = state(scene);
  return {
    start(strike: TreeStrike) {
      trees.live = strike;
      trees.progress = 0;
      refresh(scene, trees);
    },
    update(progress: number) {
      if (!trees.live || trees.progress === 1) return;
      trees.progress = progress;
      for (const [mesh, batch] of trees.moving) {
        if (!mesh.parent) {
          trees.moving.delete(mesh);
          continue;
        }
        if (mesh.instanceMatrix.version !== batch.version) {
          plant(trees, mesh, true);
          continue;
        }
        for (const fall of batch.falls) pose(mesh, fall, progress);
        mesh.instanceMatrix.needsUpdate = true;
        batch.version = mesh.instanceMatrix.version;
      }
    },
    reset() {
      delete trees.live;
      for (const [mesh, batch] of trees.moving) {
        if (mesh.instanceMatrix.version !== batch.version) continue;
        for (const fall of batch.falls) mesh.setMatrixAt(fall.slot, fall.upright);
        mesh.instanceMatrix.needsUpdate = true;
      }
      trees.moving.clear();
    },
  };
}
