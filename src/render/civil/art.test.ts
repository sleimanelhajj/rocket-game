import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';

it('loads a self-contained New Shepard model with independently movable, grounded parts', async () => {
  const bytes = readFileSync('public/assets/models/new-shepard.glb');
  expect(bytes.byteLength).toBeLessThanOrEqual(3 * 1024 * 1024);
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  expect(scene.children.map((part) => part.name).sort()).toEqual(['Booster', 'Capsule']);
  const booster = scene.getObjectByName('Booster');
  const capsule = scene.getObjectByName('Capsule');
  if (!booster || !capsule) throw new Error('Missing NS-13 scene roots');
  expect(booster.position).toEqual(new Vector3());
  expect(capsule.position).toEqual(new Vector3());
  const hull = new Box3().setFromObject(booster, true);
  const cabin = new Box3().setFromObject(capsule, true);
  expect(hull.min.y).toBeCloseTo(0);
  expect(hull.max.y).toBeCloseTo(cabin.min.y);
  expect(cabin.min.y).toBeCloseTo(14.9);
  expect(cabin.max.y).toBeCloseTo(18);

  const materials = new Map<string, MeshStandardMaterial>();
  let draws = 0;
  let triangles = 0;
  scene.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    draws++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
    expect(mesh.material).toBeInstanceOf(MeshStandardMaterial);
    materials.set(mesh.material.name, mesh.material);
  });
  expect(draws).toBeLessThanOrEqual(24);
  expect(triangles).toBeLessThanOrEqual(48000);
  const ink = materials.get('OriginBlue')?.color;
  expect(ink?.b).toBeGreaterThan(ink?.r ?? 1);
  expect(materials.get('SapphireGlass')?.roughness).toBeLessThan(0.25);
  expect(materials.get('Titanium')?.metalness).toBeGreaterThan(0.5);
});
