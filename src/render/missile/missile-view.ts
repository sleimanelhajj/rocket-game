/**
 * Missile views: the Blender GLB model (normal case) and the code-built placeholder (fallback when the GLB
 * fails to load). Both implement MissileView. Spec: docs/specs/missile-view.md
 */
import { BoxGeometry, Group, LatheGeometry, Mesh, Vector3, type Object3D } from 'three/webgpu';
import type { KinematicSnapshot } from '@/core';
import { MISSILE_VISUALS, VEHICLE_MODELS } from '@/config/missile-visuals';
import type { EffectsTierSettings } from '@/config/effects';
import { createFlatMaterial } from '@/render/materials';
import { buildMissileProfile } from './missile-profile';
import { createExhaustFlame, type ExhaustFlame } from './exhaust-flame';
import { socketPositionInModel } from './vehicle-placement';
import { createFleet } from './fleet';
import type { Track } from '@/config/career';
import { createSpentBoosters } from './spent-booster';

export interface MissileVisualState {
  readonly snapshot: KinematicSnapshot & { ageS?: number };
  readonly throttle: number;
  readonly engineOn: boolean;
  readonly visible: boolean;
  /** Seconds, for flame flicker. */
  readonly timeS: number;
  /** Which engine is burning: solid booster, turbofan cruise, or nothing. Default 'booster' when engineOn. */
  readonly propulsion?: 'booster' | 'cruise' | 'off';
  /** Booster still on the airframe; when it turns false in flight a copy separates and falls. Default true. */
  readonly boosterAttached?: boolean;
  /** Seeking a presentation must not advance the live debris clock. */
  readonly replay?: boolean;
  /** MQ-9 release follows the same snapshot in live play and replay. */
  readonly payloadReleased?: boolean;
  /** Seconds since release on the active presentation timeline. */
  readonly payloadAgeS?: number;
  vehicle?: number;
  preview?: { track: Track | 'vehicle' | null; time: number };
  steering?: { pitch: number; yaw: number; roll: number };
  damaged?: boolean;
}

export interface MissileView {
  readonly object: Group;
  update(state: MissileVisualState): void;
  /** Nozzle exit in world space and the exhaust direction (unit, opposite the nose). Valid after update(). */
  exhaust(outPosition: Vector3, outDirection: Vector3): void;
  setEffectsTier(tier: EffectsTierSettings): void;
  /** World-space falling debris (spent booster); add to the scene once. */
  readonly debris: Group;
  /** Clears debris (new run). */
  reset(): void;
  dispose(): void;
}

interface Staging {
  /** Booster mesh in the model (null for models without one). */
  readonly booster: Object3D | null;
  /** Nozzle positions in the view's local space. */
  readonly cruiseNozzle: Vector3;
  readonly boosterNozzle: Vector3;
}

const LOCAL_EXHAUST_DIR = new Vector3(0, 0, -1);

function wrapView(
  object: Group,
  flame: ExhaustFlame,
  staging: Staging,
  disposeModel: () => void,
): MissileView {
  object.add(flame.object);
  const spent = createSpentBoosters();
  let attached = true;
  let lastT = 0;
  return {
    object,
    debris: spent.root,
    update({
      snapshot,
      throttle,
      engineOn,
      visible,
      timeS,
      propulsion,
      boosterAttached = true,
      replay = false,
    }) {
      object.visible = visible;
      object.position.copy(snapshot.position);
      object.quaternion.copy(snapshot.orientation);
      object.updateMatrixWorld();
      if (staging.booster) {
        if (!replay && attached && !boosterAttached && visible)
          spent.separate(staging.booster, snapshot.velocity);
        staging.booster.visible = boosterAttached;
      }
      if (!replay) attached = boosterAttached;
      const mode = propulsion ?? (engineOn ? 'booster' : 'off');
      flame.object.position.copy(
        mode === 'cruise' || !staging.booster ? staging.cruiseNozzle : staging.boosterNozzle,
      );
      flame.update(throttle, engineOn && mode !== 'off', timeS, mode === 'cruise' ? 'turbofan' : 'rocket');
      object.updateMatrixWorld();
      if (!replay) {
        spent.update(Math.max(0, timeS - lastT));
        lastT = timeS;
      }
    },
    reset() {
      spent.clear();
      attached = true;
      if (staging.booster) staging.booster.visible = true;
    },
    exhaust(outPosition, outDirection) {
      flame.object.getWorldPosition(outPosition);
      outDirection.copy(LOCAL_EXHAUST_DIR).applyQuaternion(object.quaternion);
    },
    setEffectsTier(tier) {
      flame.setTier(tier);
    },
    dispose() {
      flame.dispose();
      disposeModel();
    },
  };
}

/**
 * Missile from the loaded GLB template. The template is cloned (geometry/materials shared, owned by the
 * template), so dispose() only frees the flame.
 */
export function createGlbMissileView(template: Object3D): MissileView {
  if (template.getObjectByName('Grad')) return createFleet(template);
  const object = new Group();
  object.name = 'missile';
  const model = template.clone(true);
  model.position.set(0, 0, 0);
  model.quaternion.identity();
  model.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = true;
  });
  object.add(model);
  const flame = createExhaustFlame();
  const m = VEHICLE_MODELS.missile;
  const staging: Staging = {
    booster: model.getObjectByName(m.boosterNode) ?? null,
    cruiseNozzle: socketPositionInModel(template, m.exhaustSocket),
    boosterNozzle: socketPositionInModel(template, m.boosterSocket),
  };
  return wrapView(object, flame, staging, () => undefined);
}

/** TEMPORARY-style code-built missile, used only when the GLB cannot be loaded. */
export function createPlaceholderMissileView(v = MISSILE_VISUALS): MissileView {
  const object = new Group();
  object.name = 'missile';
  const bodyMat = createFlatMaterial(0xe8e6df, { roughness: 0.5, metalness: 0.2 });
  const accentMat = createFlatMaterial('warningRed');

  const bodyGeo = new LatheGeometry(buildMissileProfile(v), v.radialSegments).rotateX(Math.PI / 2);
  const body = new Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  object.add(body);

  const finGeo = new BoxGeometry(0.03, v.finSpanM, v.finChordM);
  const finZ = -v.lengthM / 2 + v.finChordM / 2 + 0.05;
  for (let i = 0; i < v.finCount; i++) {
    const fin = new Mesh(finGeo, accentMat);
    const a = (i / v.finCount) * Math.PI * 2 + Math.PI / 4;
    const d = v.bodyRadiusM + v.finSpanM / 2;
    fin.position.set(Math.cos(a) * d, Math.sin(a) * d, finZ);
    fin.rotation.z = a - Math.PI / 2;
    fin.castShadow = true;
    object.add(fin);
  }

  const flame = createExhaustFlame();
  const nozzle = new Vector3(0, 0, -v.lengthM / 2);
  return wrapView(object, flame, { booster: null, cruiseNozzle: nozzle, boosterNozzle: nozzle }, () => {
    [bodyGeo, finGeo].forEach((g) => g.dispose());
    [bodyMat, accentMat].forEach((m) => m.dispose());
  });
}
