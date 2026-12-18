/** Metric models, animated cosmetic parts and the inspection turntable. */
import { Group, Mesh, Vector3, MathUtils, type Object3D, type PerspectiveCamera } from 'three/webgpu';
import { createExhaustFlame } from './exhaust-flame';
import { createSpentBoosters } from './spent-booster';
import type { MissileView } from './missile-view';
import { boostFactor, SEJJIL_DROP, SARMAT_FIRST_DROP, SARMAT_LAST_DROP } from '@/config/arc-run';
import type { Track } from '@/config/career';
export const names = ['Grad', 'Tomahawk', 'Khorramshahr', 'Sejjil', 'Sarmat'];
export const lengths = [2.73, 6.2, 13.3, 18, 35.3];
export const lengthOf = (i: number) => lengths[i] ?? lengths[0]!;
const drops = [
  [],
  [{ name: 'booster', at: 0.85, end: 0.18 }],
  [],
  [{ name: 'StageS', at: SEJJIL_DROP, end: 0.435 }],
  [
    { name: 'StageR1', at: SARMAT_FIRST_DROP, end: 0.38 },
    { name: 'StageR2', at: SARMAT_LAST_DROP, end: 0.635 },
  ],
];
export function createFleet(template: Object3D): MissileView {
  const object = new Group();
  object.name = 'missile';
  const models = names.map((name) => {
    const m = template.getObjectByName(name)!.clone();
    object.add(m);
    m.traverse((p) => {
      if (p instanceof Mesh) {
        p.castShadow = true;
        p.material.side = 2;
      }
    });
    const parts: Record<string, Object3D> = {};
    m.traverse((child) => {
      parts[child.name] = child;
    });
    return { m, parts };
  });
  const flame = createExhaustFlame(),
    spent = createSpentBoosters();
  object.add(flame.object);
  // A seekable visual copy never mutates the live debris clock. It shares
  // the stage's geometry, including all four child fin pivots on Sejjil.
  const replayParts = new Map<Object3D, Object3D>();
  const down = new Vector3();
  let lastT = 0,
    previousAge = 0,
    previousVehicle = -1;
  return {
    object,
    debris: spent.root,
    update({
      snapshot,
      visible,
      timeS,
      engineOn,
      throttle,
      replay,
      vehicle = 0,
      preview,
      steering,
      damaged,
    }) {
      const index = models[vehicle] ? vehicle : 0;
      const { m, parts } = models[index]!,
        age = snapshot.ageS ?? 0;
      object.visible = visible;
      object.position.copy(snapshot.position);
      object.quaternion.copy(snapshot.orientation);
      for (const copy of replayParts.values()) copy.visible = false;
      if (!replay) {
        if (previousVehicle !== index || age < previousAge) {
          previousAge = 0;
          spent.clear();
          lastT = timeS;
        }
        previousVehicle = index;
      }
      for (const item of models) item.m.visible = item.m === m;
      const length = lengthOf(index);
      const lift = Math.max(0, length / 2 - 2.25) * (1 - MathUtils.smootherstep(age, 0, 1.6));
      m.position.set(
        0,
        [0, 0.02, 0.61, 0.38, 1.25][index]! * (1 - MathUtils.smootherstep(age, 0, 1.6)),
        lift,
      );
      if (preview) m.position.set(0, 0, 0);
      const previewAge = preview?.time ?? 0;
      const pulse = preview ? Math.sin(Math.PI * Math.min(1, previewAge / 1.2)) : 0;
      const deploy = preview ? 1 - pulse * 0.85 : MathUtils.smootherstep(age, 0.85, 1.6);
      if (parts.WingL && parts.WingR) {
        parts.WingL.rotation.y = -(1 - deploy) * 1.48;
        parts.WingR.rotation.y = (1 - deploy) * 1.48;
      }
      for (let i = 0; i < 4; i++) {
        const fin = parts[names[index] + 'Fin' + i];
        if (!fin) continue;
        fin.visible = !(damaged && i === 0);
        const command = i % 2 ? (steering?.yaw ?? 0) : (steering?.pitch ?? 0);
        const deflect = 0.35 * (command + (i < 2 ? 1 : -1) * (steering?.roll ?? 0)) + pulse * 0.37;
        fin.rotation.set(i % 2 ? 0 : deflect, i % 2 ? deflect : 0, 0);
      }
      let nozzle = -length / 2;
      for (const part of drops[index] ?? []) {
        const mesh = parts[part.name]!;
        const released = age >= part.at;
        if (visible && !replay && released && previousAge < part.at) spent.separate(mesh, snapshot.velocity);
        const elapsed = age - part.at;
        if (visible && replay && released && elapsed < 3 && index >= 3) {
          let copy = replayParts.get(mesh);
          if (!copy) {
            copy = mesh.clone(true);
            copy.name = 'Replay ' + part.name;
            replayParts.set(mesh, copy);
            object.add(copy);
          }
          copy.visible = true;
          copy.position.copy(mesh.position);
          copy.position.z -= elapsed * (3 + 0.15 * snapshot.velocity.length());
          down.set(0, -4.9 * elapsed * elapsed, 0).applyQuaternion(object.quaternion.clone().invert());
          copy.position.add(down);
          copy.rotation.set(1.6 * elapsed, 0, 0.64 * elapsed);
          for (const child of copy.children) {
            const original = parts[child.name];
            if (original) {
              child.visible = original.visible;
              child.quaternion.copy(original.quaternion);
            }
          }
        }
        mesh.visible = !released;
        if (released) nozzle = length * (part.end - 0.5);
      }
      const cruise = index === 1 && age >= 0.85;
      const strength = [0.29, 1, 1.5, 1.65, 2.6][index]!;
      flame.object.position.copy(m.position);
      flame.object.position.z += nozzle;
      flame.object.scale.setScalar(strength);
      if (!preview) flame.object.scale.z *= boostFactor(index, age);
      const test = !!preview && (preview.track === 'propulsion' || preview.track === 'fuel') && pulse > 0;
      flame.update(test ? pulse : throttle, engineOn || test, timeS, cruise ? 'turbofan' : 'rocket');
      object.updateMatrixWorld();
      if (!replay) {
        spent.update(Math.max(0, timeS - lastT));
        lastT = timeS;
        previousAge = age;
      }
    },
    exhaust(p, d) {
      flame.object.getWorldPosition(p);
      d.set(0, 0, -1).applyQuaternion(object.quaternion);
    },
    setEffectsTier(t) {
      flame.setTier(t);
    },
    reset() {
      previousAge = 0;
      for (const copy of replayParts.values()) copy.visible = false;
      spent.clear();
    },
    dispose() {
      flame.dispose();
      spent.clear();
    },
  };
}
const direction = new Vector3();
export function inspectVehicle(
  camera: PerspectiveCamera,
  object: Object3D,
  vehicle: number,
  track: Track | 'vehicle' | null,
  seconds: number,
  reduced: boolean,
  portrait: boolean,
) {
  const L = lengthOf(vehicle);
  const t = reduced ? 0 : Math.min(seconds, 1.3);
  const pulse = Math.sin((Math.PI * t) / 1.3);
  const near =
    track === 'warhead' || track === 'radius' ? 1 : track === 'propulsion' || track === 'controls' ? -1 : 0;
  object.rotation.set(
    -0.18 - 0.15 * pulse,
    1.9 + (reduced ? 0 : Math.sin(seconds * 0.52) * 0.25) + pulse * 0.48,
    0.07 + pulse * 0.5,
    'YXZ',
  );
  object.position.y += 2 + L * 0.26;
  const width = portrait ? 0.81 : 0.47;
  camera.fov = 30;
  const dist =
    (L / (2 * Math.tan(Math.PI / 12) * Math.min(1, camera.aspect * width))) * (1.14 - 0.21 * pulse);
  direction
    .set(0, 0, 1)
    .applyQuaternion(object.quaternion)
    .multiplyScalar(L * near * pulse * 0.19)
    .add(object.position);
  camera.position.copy(direction);
  camera.position.y += dist * 0.18;
  camera.position.z += dist;
  camera.lookAt(direction);
  camera.updateProjectionMatrix();
  object.updateMatrixWorld();
}
