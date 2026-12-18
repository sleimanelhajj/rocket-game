/** Advance scout. See docs/specs/scout.md. */
import { Group, Mesh, type Material } from 'three/webgpu';
import { loadModel } from './packed-model';

export async function loadScout(): Promise<{ root: Group; update(seconds: number): void; dispose(): void }> {
  const { scene: root } = await loadModel(import.meta.env.BASE_URL + 'assets/models/scout.glb');
  const materials = new Set<Material>();
  const meshes: Mesh[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    meshes.push(node);
    node.castShadow = true;
    node.receiveShadow = true;
    for (const material of [node.material].flat()) materials.add(material);
  });
  const hips = root.getObjectByName('Hips')!;
  const torso = root.getObjectByName('Torso')!;
  const head = root.getObjectByName('Head')!;
  const legs = ['L', 'R'].map((side) => ({
    thigh: root.getObjectByName('Thigh' + side)!,
    shin: root.getObjectByName('Shin' + side)!,
    boot: root.getObjectByName('Boot' + side)!,
  }));

  function update(seconds: number) {
    const phase = seconds * Math.PI * 3.2;
    let reach = 0;
    for (const [i, { thigh, shin, boot }] of legs.entries()) {
      const t = phase + i * Math.PI;
      const upper = -0.23 - 0.59 * Math.cos(t);
      const lower = 0.53 - 0.68 * Math.cos(t - 0.34);
      const sole = Math.max(0, lower - 0.22) * 0.86;
      thigh.rotation.x = upper;
      shin.rotation.x = lower - upper;
      boot.rotation.x = sole - lower;
      // Hip offset, thigh, shin and toe reach from the exported joint pivots.
      reach = Math.max(
        reach,
        0.01 + 0.43 * Math.cos(upper) + 0.42 * Math.cos(lower) + 0.09 * Math.cos(sole) + 0.2 * Math.sin(sole),
      );
    }
    hips.position.y = Math.max(reach, 0.89 + 0.035 * Math.cos(phase * 2));
    hips.rotation.y = 0.075 * Math.cos(phase);
    head.rotation.set(-0.12, 0.13 * Math.cos(phase), -0.035 * Math.sin(phase));
    torso.rotation.set(
      0.15 + 0.022 * Math.sin(phase * 2),
      -0.21 * Math.cos(phase),
      0.04 * Math.sin(phase),
      'YXZ',
    );
  }
  update(0);
  return {
    root,
    update,
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
