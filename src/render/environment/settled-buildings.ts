/** District-local ruins. No physics world survives the impact. See building-damage.md. */
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three/webgpu';
import { buildingKey, type DamageMap, type BuildingDamage } from '@/sim/world/building-damage';
import { rubbleLayer } from './rubble-layer';
import { prepareBreakup, SETTLED } from './building-breakup';

interface Lot {
  key: string;
  close: InstancedMesh;
  simple?: InstancedMesh;
  i: number;
  simpleIndex: number;
  intact: Matrix4;
  fallback?: { id: number; hit: BuildingDamage };
  saved?: BuildingDamage;
  ruin?: InstancedMesh;
}
const hidden = new Matrix4().makeScale(0.0001, 0.0001, 0.0001);
const empty: readonly number[] = [];
export function settledBuildings(parent: Group) {
  const lots: Lot[] = [];
  let slabs: ReturnType<ReturnType<typeof rubbleLayer>['build']>;
  function rebuildSlabs() {
    slabs?.dispose();
    const layer = rubbleLayer();
    for (const { saved, intact, close } of lots) {
      if (!saved) continue;
      const [w, h, d] = close.userData.box;
      const origin = new Vector3(saved.x, saved.y, saved.z)
        .sub(parent.position)
        .applyMatrix4(intact.clone().invert());
      layer.add(intact, origin, w, h, d, saved.power, true, saved.full, saved.radius);
    }
    slabs = layer.build();
    if (!slabs) return;
    slabs.update(SETTLED);
    slabs.mesh.name = 'Settled slabs';
    slabs.mesh.frustumCulled = true;
    slabs.mesh.castShadow = false;
    parent.add(slabs.mesh);
    slabs.freeze();
  }
  let last: DamageMap | undefined,
    ids: readonly number[] = empty;
  function add(
    close: InstancedMesh,
    i: number,
    x: number,
    z: number,
    simple?: InstancedMesh,
    id?: number,
    simpleIndex = i,
  ) {
    const intact = new Matrix4();
    close.getMatrixAt(i, intact);
    const fallback =
      id === undefined
        ? undefined
        : { id, hit: { x, y: intact.elements[13]!, z, power: 1.35, radius: 18, full: true } };
    lots.push({ key: buildingKey(x, z), close, simple, i, simpleIndex, intact, fallback });
    close.userData.ruined ??= new Set<number>();
  }
  function release(lot: Lot) {
    if (!lot.ruin) return;
    lot.ruin.removeFromParent();
    lot.ruin.geometry.dispose();
    lot.ruin.dispose();
    lot.ruin = undefined;
  }
  function update(damage: DamageMap, completed: readonly number[] = empty) {
    if (last === damage && ids === completed) return;
    last = damage;
    ids = completed;
    let changed = false;
    for (const lot of lots) {
      const { key, close, simple, i, intact, fallback } = lot;
      const saved = damage.get(key) ?? (fallback && ids.includes(fallback.id) ? fallback.hit : undefined);
      if (lot.saved === saved) continue;
      release(lot);
      changed = true;
      lot.saved = saved;
      for (const mesh of [close, simple]) {
        if (!mesh) continue;
        mesh.setMatrixAt(mesh === simple ? lot.simpleIndex : i, saved ? hidden.copyPosition(intact) : intact);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (!saved) {
        close.userData.ruined.delete(i);
        continue;
      }
      close.userData.ruined.add(i);
      const local = new Vector3(saved.x, saved.y, saved.z)
        .sub(parent.position)
        .applyMatrix4(intact.clone().invert());
      // Distant facades retain the building silhouette without every window frame.
      const source = (saved.full && simple) || close;
      const task = prepareBreakup(source.geometry, false, false, 'civilian', false);
      let result = task.next();
      while (!result.done) result = task.next();
      result.value.update(SETTLED, local.x, local.z, saved.power, saved.radius, local.y, saved.full);
      const geometry = result.value.geometry;
      geometry.computeBoundingSphere();
      const rubble = new InstancedMesh(geometry, source.material, 1);
      rubble.name = 'Settled masonry';
      rubble.setMatrixAt(0, intact);
      rubble.receiveShadow = true;
      rubble.castShadow = !saved.full;
      if (!saved.full) {
        rubble.userData = { impactKind: 'building', partial: true, box: close.userData.box };
        const hq = close.userData.headquarters;
        if (hq?.index === i) rubble.userData.headquarters = { id: hq.id, index: 0 };
      }
      lot.ruin = rubble;
      parent.add(rubble);
    }
    if (changed) rebuildSlabs();
  }
  return {
    add,
    update,
    dispose() {
      slabs?.dispose();
      for (const lot of lots) release(lot);
      lots.length = 0;
    },
  };
}
