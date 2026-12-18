// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { vi } from 'vitest';
import { loadScout } from './scout';

it('animates the exported scout in place and releases its meshes', async () => {
  const bytes = readFileSync('public/assets/models/scout.glb');
  expect(bytes.length).toBeLessThan(350000);
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const { root, update, dispose } = await loadScout();
  load.mockRestore();
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh) meshes.push(o);
  });
  expect(meshes.length).toBeLessThan(10);
  for (const mesh of meshes) expect(mesh.geometry.hasAttribute('color')).toBe(true);
  const foot = (side: string) => root.getObjectByName('Boot' + side)!.getWorldPosition(new Vector3()).z;
  const torso = root.getObjectByName('Torso')! as Mesh;
  expect(new Box3().setFromObject(torso, true).max.z).toBeGreaterThan(0.32);
  const stride = [];
  for (let i = 0; i < 60; i++) {
    update(i / 60);
    const bounds = new Box3().setFromObject(root, true);
    expect(bounds.min.y).toBeGreaterThan(-0.025);
    expect(bounds.min.y).toBeLessThan(0.17);
    expect(bounds.max.y).toBeGreaterThan(1.58);
    expect(bounds.max.y).toBeLessThan(2);
    stride.push(foot('L') - foot('R'));
  }
  expect(Math.min(...stride)).toBeLessThan(-0.55);
  expect(Math.max(...stride)).toBeGreaterThan(0.55);
  root.position.set(2, 3, 4);
  update(0);
  expect(root.position.toArray()).toEqual([2, 3, 4]);
  const geometry = vi.spyOn(torso.geometry, 'dispose');
  const material = vi.spyOn([torso.material].flat()[0]!, 'dispose');
  dispose();
  expect(geometry).toHaveBeenCalledOnce();
  expect(material).toHaveBeenCalledOnce();
});
