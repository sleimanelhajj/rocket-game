/**
 * Spent solid booster: at burnout a copy of the booster mesh separates and tumbles away under gravity.
 * Render-only. Spec: docs/specs/missile-tomahawk.md §2.4
 */
import { Group, Quaternion, Vector3, type Object3D } from 'three/webgpu';

const GRAVITY = 9.81;
const LIFE_S = 8;
/** Fraction of the missile's velocity the booster keeps at separation (it is heavier per drag area). */
const KEEP_VELOCITY = 0.85;
const SEPARATION_PUSH_MPS = 3;
const TUMBLE_RAD_PER_S = 1.6;
const DRAG_PER_S = 0.08;

export interface SpentBoosters {
  /** Add to the scene once; holds the falling boosters in world space. */
  readonly root: Group;
  /** Detach a copy of `booster` (world transform taken from the live object) moving with `velocity`. */
  separate(booster: Object3D, velocity: Vector3): void;
  update(dtS: number): void;
  clear(): void;
}

interface Falling {
  readonly obj: Object3D;
  readonly vel: Vector3;
  readonly spin: Vector3;
  age: number;
}

export function createSpentBoosters(): SpentBoosters {
  const root = new Group();
  root.name = 'spent-boosters';
  const falling: Falling[] = [];
  const q = new Quaternion();
  const axis = new Vector3();

  const remove = (i: number): void => {
    const f = falling[i];
    if (f) root.remove(f.obj);
    falling.splice(i, 1);
  };

  return {
    root,
    separate(booster, velocity) {
      booster.updateWorldMatrix(true, false);
      const obj = booster.clone(true);
      booster.matrixWorld.decompose(obj.position, obj.quaternion, obj.scale);
      obj.visible = true;
      root.add(obj);
      const back = new Vector3(0, 0, -1).applyQuaternion(obj.quaternion).multiplyScalar(SEPARATION_PUSH_MPS);
      falling.push({
        obj,
        vel: velocity.clone().multiplyScalar(KEEP_VELOCITY).add(back),
        spin: new Vector3(TUMBLE_RAD_PER_S, 0, TUMBLE_RAD_PER_S * 0.4),
        age: 0,
      });
    },
    update(dt) {
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i]!;
        f.age += dt;
        if (f.age > LIFE_S) {
          remove(i);
          continue;
        }
        f.vel.y -= GRAVITY * dt;
        f.vel.multiplyScalar(Math.exp(-DRAG_PER_S * dt));
        f.obj.position.addScaledVector(f.vel, dt);
        const rate = f.spin.length();
        q.setFromAxisAngle(axis.copy(f.spin).divideScalar(rate), rate * dt);
        f.obj.quaternion.multiply(q);
      }
    },
    clear() {
      while (falling.length) remove(falling.length - 1);
    },
  };
}
