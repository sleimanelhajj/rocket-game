// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Scene } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSandboxView } from './sandbox-view';
import type { SandboxPiece } from '@/config/sandbox-layout';
import { buildingKey } from '@/sim/world/building-damage';

vi.mock('./packed-model', () => ({
  loadModel: (url: string) =>
    new GLTFLoader().parseAsync(
      Uint8Array.from(readFileSync('public/assets/models/' + url.split('/').pop())).buffer,
      '',
    ),
}));

it('streams both libraries, then removes old meshes on edits and exit', async () => {
  const scene = new Scene();
  const view = createSandboxView(scene, { seaLevel: 0, halfExtent: 22000, groundHeightAt: () => 30 });
  const layout = [
    { id: 1000, model: 'Tower', x: -176, z: 9456 },
    { id: 1001, model: 'Radar', x: -132, z: 9456 },
  ];
  const draw = (pieces: SandboxPiece[], active = true) =>
    view.update(active, { x: -176, y: 30, z: 9456 }, 0, null, [], 0, 0, 1, undefined, pieces);
  await vi.waitFor(() => {
    draw(layout);
    expect(scene.getObjectByName('Tower')).toBeDefined();
    expect(scene.getObjectByName('course-prop-1001')?.position.toArray()).toEqual([-132, 30.12, 9456]);
  });
  expect(scene.getObjectByName('Pocket parks')).toBeUndefined();
  const at = { x: -176, y: 30, z: 9456 };
  const damage = new Map([[buildingKey(at.x, at.z), { ...at, power: 1, radius: 30, full: true }]]);
  view.impact(at, 30, 0);
  view.update(true, at, 0, null, [], 0, 0, 1, damage, layout);
  expect(scene.getObjectByName('Settled masonry')).toBeUndefined();
  view.reset();
  view.update(true, at, 0, null, [], 0, 0, 1, damage, layout);
  expect(scene.getObjectByName('Settled masonry')).toBeDefined();
  draw(layout.slice(1));
  expect(scene.getObjectByName('Tower')).toBeUndefined();
  expect(scene.getObjectByName('Settled masonry')).toBeUndefined();
  draw(layout, false);
  expect(scene.children).toHaveLength(0);
  view.dispose();
  draw(layout);
  expect(scene.children).toHaveLength(0);
});
