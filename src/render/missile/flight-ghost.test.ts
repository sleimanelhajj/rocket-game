import { BufferGeometry, Group, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three/webgpu';
import type { GhostTrack } from '@/core/flight-history';
import { createFlightGhost } from './flight-ghost';

const track: GhostTrack = [
  [0, 10, 20, 30, 0, 0, 0, 1],
  [1, 20, 30, 40, 0, 1, 0, 0],
  [1.1, 22, 30, 40, 0, 1, 0, 0],
];

it('interpolates position and orientation without changing the original model and hides out of range', () => {
  const scene = new Scene();
  const template = new Group();
  const mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  mesh.name = 'body';
  mesh.castShadow = true;
  template.add(mesh);
  const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
  const ghost = createFlightGhost(scene, template);
  ghost.update(track, 0.5);
  const copy = scene.getObjectByName('body') as Mesh;
  expect(copy).not.toBe(mesh);
  expect(copy.getWorldPosition(new Vector3()).toArray()).toEqual([15, 25, 35]);
  expect(copy.getWorldDirection(new Vector3()).x).toBeCloseTo(1);
  expect(copy.castShadow).toBe(false);
  expect(copy.geometry).toBe(mesh.geometry);
  expect(copy.material).not.toBe(mesh.material);
  expect(mesh.material.transparent).toBe(false);
  const release = vi.spyOn(copy.material as MeshBasicMaterial, 'dispose');
  ghost.update(track, 1.05);
  expect(copy.getWorldPosition(new Vector3()).x).toBeCloseTo(21);
  ghost.update(track, 1.11);
  expect(scene.children.every((child) => !child.visible)).toBe(true);
  ghost.update(track, 0.1);
  expect(scene.children.some((child) => child.visible)).toBe(true);
  ghost.update(null, 0.2);
  expect(scene.children.every((child) => !child.visible)).toBe(true);
  ghost.dispose();
  expect(scene.children).toHaveLength(0);
  expect(release).toHaveBeenCalledOnce();
  expect(geometryDispose).not.toHaveBeenCalled();
});

it('keeps a trail when models are unavailable and accepts missing tracks', () => {
  const scene = new Scene();
  const ghost = createFlightGhost(scene, undefined);
  ghost.update(null, 0);
  ghost.update(track, 0.25);
  expect(scene.children.some((child) => child.visible)).toBe(true);
  ghost.dispose();
  expect(scene.children).toHaveLength(0);
});
