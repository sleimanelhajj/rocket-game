import {
  BoxGeometry,
  MeshBasicMaterial,
  SphereGeometry,
  Mesh,
  Vector3,
  Group,
  type Object3D,
  type Scene,
} from 'three/webgpu';
import type { CourseTarget } from '@/config/target-course';

export function createRaidView(scene: Scene, fleet?: Object3D) {
  const root = new Group();
  root.name = 'Incoming raid';
  scene.add(root);
  for (const key of ['Apache', 'Falcon']) {
    const obj = fleet?.getObjectByName(key)?.clone();
    if (obj) root.add(obj);
  }
  const glow = new MeshBasicMaterial({ color: 0xffd675, toneMapped: false });
  const streak = new Mesh(new BoxGeometry(0.34, 0.34, 5.4), glow);
  streak.name = 'Raid tracer';
  const flash = new Mesh(new SphereGeometry(1, 10, 7), glow);
  flash.name = 'Raid flash';
  streak.visible = flash.visible = false;
  scene.add(streak, flash);
  const start = new Vector3(),
    finish = new Vector3();
  let tank: Object3D | undefined;
  const rotor = root.getObjectByName('MainRotor');

  return {
    update(
      t: CourseTarget | undefined,
      time: number,
      source?: Object3D,
      volley?: number,
      pad?: { x: number; y: number; z: number },
    ) {
      if (t?.model === 'Tank' && !tank && source) {
        tank = source.clone();
        tank.position.setScalar(0);
        tank.name = 'Tank';
        tank.castShadow = true;
        root.add(tank);
      }
      root.visible = !!t;
      streak.visible = flash.visible = false;
      if (!t) return;
      if (volley !== undefined && pad) {
        start.set(t.x, t.y + t.size[1] * 0.6, t.z);
        finish.set(pad.x, pad.y + 1.9, pad.z);
        streak.visible = true;
        streak.position.lerpVectors(start, finish, volley);
        streak.lookAt(finish);
        if (volley < 0.17 || volley > 0.85) {
          flash.visible = true;
          flash.position.copy(volley < 0.17 ? start : finish);
          flash.scale.setScalar(volley < 0.17 ? 4 * (1 - volley / 0.17) : (5 * (volley - 0.85)) / 0.15);
        }
      }
      root.position.set(t.x, t.y, t.z);
      root.rotation.y = Math.atan2(-t.east, t.north);
      for (const obj of root.children) obj.visible = obj.name === t.model;
      if (rotor) rotor.rotation.y = time * 31;
    },
    dispose() {
      root.removeFromParent();
      root.clear();
      scene.remove(streak, flash);
      streak.geometry.dispose();
      flash.geometry.dispose();
      glow.dispose();
    },
  };
}
