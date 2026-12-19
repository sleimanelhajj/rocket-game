/** Aircraft use their parent objective's contact and saved damage. See course-art.md. */
import { Mesh, type Group } from 'three/webgpu';
import { HANGAR_ID, jetKey, parkedJets, reachedJet } from '@/config/airfield';
import { courseBurstFor } from '@/config/effects';
import type { BuildingDamage, DamageMap } from '@/sim/world/building-damage';
import { prepareBreakup, type BuildingBreakup } from './building-breakup';
import type { FocusPoint } from './types';

export function createBay(root: Group, kit: Group, id: number, floor: Mesh, ground: number) {
  function place(model: string, name: string) {
    const source = kit.getObjectByName(model);
    if (!(source instanceof Mesh)) return;
    const mesh = new Mesh(source.geometry, source.material);
    mesh.name = name;
    mesh.position.copy(floor.position);
    mesh.receiveShadow = true;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  }
  const runway = id === HANGAR_ID ? place('RunwayExtension', 'runway-extension') : undefined;
  const aircraft = parkedJets(id).flatMap((jet) => {
    const mesh = place(jet.model, 'parked-' + id + '-' + jet.model);
    if (!mesh) return [];
    mesh.castShadow = true;
    mesh.position.x += jet.x;
    mesh.position.y += jet.y;
    mesh.position.z += jet.z;
    const source = mesh.geometry;
    // Share the unbroken aircraft with the fortress. Only the wreck uses a private buffer.
    const prepare = prepareBreakup(source, false, false, 'vehicle', false);
    const delay = courseBurstFor(jet.model).delay;
    let wreck: BuildingBreakup | undefined;
    return [
      {
        mesh,
        key: jetKey(id, jet),
        sample(at: FocusPoint, age: number, power: number, radius: number, full: boolean, advance: boolean) {
          const x = at.x - mesh.position.x,
            y = at.y - mesh.position.y,
            z = at.z - mesh.position.z;
          const hit = full || reachedJet(x, at.y - ground - jet.y, z, radius);
          if (!wreck && (advance || hit)) {
            let step = prepare.next();
            while (hit && !step.done) step = prepare.next();
            if (step.done) wreck = step.value;
          }
          if (!hit || !wreck) {
            mesh.geometry = source;
            return;
          }
          mesh.geometry = wreck.geometry;
          wreck.update(Math.max(0, age - delay), x, z, power, radius || 10, y);
        },
        dispose: () => wreck?.dispose(),
      },
    ];
  });
  return {
    show(visible: boolean) {
      if (runway) runway.visible = visible;
      for (const jet of aircraft) jet.mesh.visible = visible;
    },
    update(
      at: FocusPoint,
      age: number,
      power: number,
      radius: number,
      full: boolean,
      advance: boolean,
      saved?: BuildingDamage,
      damage?: DamageMap,
    ) {
      for (const jet of aircraft) {
        const wreck = damage?.get(jet.key);
        if (wreck) jet.sample(wreck, Infinity, wreck.power, wreck.radius, true, false);
        else if (saved && (saved.full || (!radius && !full)))
          jet.sample(saved, Infinity, saved.power, saved.radius, saved.full, false);
        else jet.sample(at, age, power, radius, full, advance);
      }
    },
    dispose() {
      for (const jet of aircraft) jet.dispose();
    },
  };
}
