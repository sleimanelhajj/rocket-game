import { Group, type Object3D, type Scene } from 'three/webgpu';
import type { CourseTarget } from '@/config/target-course';

export function createRaidView(scene: Scene, fleet?: Object3D) {
  const root = new Group();
  root.name = 'Incoming raid';
  scene.add(root);
  for (const key of ['Apache', 'Falcon']) {
    const obj = fleet?.getObjectByName(key)?.clone();
    if (obj) root.add(obj);
  }
  let tank: Object3D | undefined;
  const rotor = root.getObjectByName('MainRotor');

  return {
    update(t: CourseTarget | undefined, time: number, source?: Object3D) {
      if (t?.model === 'Tank' && !tank && source) {
        tank = source.clone();
        tank.position.setScalar(0);
        tank.name = 'Tank';
        tank.castShadow = true;
        root.add(tank);
      }
      root.visible = !!t;
      if (!t) return;
      root.position.set(t.x, t.y, t.z);
      root.rotation.y = Math.atan2(-t.east, t.north);
      for (const obj of root.children) obj.visible = obj.name === t.model;
      if (rotor) rotor.rotation.y = time * 31;
    },
    dispose() {
      root.removeFromParent();
      root.clear();
    },
  };
}
