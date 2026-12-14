import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, TorusGeometry, type Scene } from 'three/webgpu';
import type { SkyRings } from '@/game/sky-rings';
/** Single draw, no texture. Limit the sightline to the next few rings. */
export function createRingView(scene: Scene, rings: SkyRings) {
  const geo = new TorusGeometry(1, 0.032, 5, 72);
  const mat = new MeshBasicMaterial({ toneMapped: false });
  const mesh = new InstancedMesh(geo, mat, 3);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'sky-rings';
  scene.add(mesh);
  const transform = new Matrix4(),
    gold = new Color(0xffb321),
    ice = new Color(0x53eee2);
  let first = -1;
  function update(active: boolean) {
    mesh.visible = active && rings.next < rings.gates.length;
    if (!mesh.visible || first === rings.next) return;
    first = rings.next;
    mesh.count = Math.min(3, rings.gates.length - first);
    for (let i = 0; i < mesh.count; i++) {
      const g = rings.gates[first + i]!;
      mesh.setMatrixAt(i, transform.makeScale(g.radius, g.radius, g.radius).setPosition(g.x, g.y, g.z));
      mesh.setColorAt(i, i === 0 ? gold : ice);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return {
    update,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      mat.dispose();
      geo.dispose();
    },
  };
}
