/** Local, bounded rigid-body debris simulation. Never shared with flight physics. */
import type { Vector3, Quaternion } from 'three/webgpu';
import type Rapier from '@dimforge/rapier3d-compat';

let engine: typeof Rapier | undefined;
let loading: Promise<void> | undefined;
export function warmFracturePhysics() {
  return (loading ??= import('@dimforge/rapier3d-compat')
    .then(async ({ default: api }) => {
      await api.init();
      engine = api;
    })
    .catch(() => {
      /* Keep analytic fragment motion when WebAssembly is unavailable. */
    }));
}

interface Motion {
  delay: number;
  velocity: Vector3;
  omega: Vector3;
  position: Vector3;
  rotation: Quaternion;
  shade: number;
}

export function collapseWorld() {
  const api = engine;
  if (!api) return;
  const world = new api.World({ x: 0, y: -42, z: 0 });
  world.timestep = 1 / 60;
  world.numSolverIterations = 4;
  world.createCollider(api.ColliderDesc.cuboid(320, 0.5, 320).setTranslation(0, -0.47, 0).setFriction(0.88));
  const moving = new Map<Motion, ReturnType<typeof world.createRigidBody>>();
  let elapsed = 0;
  return {
    add(m: Motion, half: Vector3) {
      if (moving.size >= 96 || half.lengthSq() < 0.6) return;
      const { x, y, z } = m.position;
      const rigid = world.createRigidBody(
        api.RigidBodyDesc.dynamic()
          .setTranslation(x, y, z)
          .setEnabled(false)
          .setLinearDamping(0.2)
          .setAngularDamping(0.67)
          .setCcdEnabled(true),
      );
      // Leave clearance between adjoining broken faces. Keep thin glass and sheet steel collidable.
      const side = (d: number) => Math.max(0.115, 0.79 * d);
      world.createCollider(
        api.ColliderDesc.cuboid(side(half.x), side(half.y), side(half.z))
          .setDensity(2)
          .setFriction(0.76)
          .setRestitution(0.15),
        rigid,
      );
      moving.set(m, rigid);
    },
    advance(time: number) {
      while (elapsed + 1 / 60 <= time + 1e-8) {
        elapsed += 1 / 60;
        for (const [m, rigid] of moving) {
          if (elapsed < m.delay || rigid.isEnabled()) continue;
          rigid.setEnabled(true);
          rigid.setLinvel(m.velocity, true);
          rigid.setAngvel(m.omega, true);
        }
        world.step();
      }
    },
    sample(m: Motion) {
      const rigid = moving.get(m);
      if (!rigid) return false;
      m.position.copy(rigid.translation());
      m.rotation.copy(rigid.rotation());
      m.shade = 1 - 0.57 * Math.min(1, Math.max(0, (elapsed - m.delay) * 2));
      return true;
    },
    dispose() {
      world.free();
    },
  };
}
