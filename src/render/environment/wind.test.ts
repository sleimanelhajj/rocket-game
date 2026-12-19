import { VEGETATION_CONFIG } from '@/config/vegetation';
import {
  MeshLambertNodeMaterial,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  Texture,
  Vector3,
} from 'three/webgpu';
import { createVegetationMaterial, windOffset } from './wind';

// Spec: docs/specs/vegetation.md §3.3 (CPU mirror of the shader formula)
const w = VEGETATION_CONFIG.wind;

it.each([
  ['veg_tree_pine_far', 43],
  ['veg_tree_broadleaf_far', 61],
  ['veg_grass', 84],
  ['veg_needles', 55],
] as const)('recovers midtones from the baked green channel of %s', (name, median) => {
  const source = new MeshStandardMaterial({ name, map: new Texture(), alphaTest: 0.4 });
  const leaves = createVegetationMaterial(source, {
    wind: w,
    ampM: 0.35,
    sunDir: new Vector3(1, 0, 0),
    translucency: 0.35,
    swayItemSize: 4,
    standIn: name.endsWith('_far'),
    grass: name === 'veg_grass',
  });
  const linear = ((median / 255 + 0.055) / 1.055) ** 2.4;
  expect(linear * leaves.color.g).toBeGreaterThan(0.11);
  expect(linear * leaves.color.g).toBeLessThan(0.32);
  expect(source.color.g).toBe(1);
  leaves.dispose();
  source.map?.dispose();
  source.dispose();
});

it('lights cutout foliage diffusely while retaining roughness on bark and rock', () => {
  const source = new MeshStandardMaterial({ roughness: 0.87 });
  const opts = { wind: w, ampM: 0.35, sunDir: new Vector3(1, 0, 0), translucency: 0.35, swayItemSize: null };
  const rock = createVegetationMaterial(source, opts);
  source.alphaTest = 0.5;
  const leaves = createVegetationMaterial(source, opts);
  expect(rock).toBeInstanceOf(MeshStandardNodeMaterial);
  expect(rock).toMatchObject({ roughness: 0.87 });
  expect(leaves).toBeInstanceOf(MeshLambertNodeMaterial);
  expect(leaves.alphaTest).toBeCloseTo(0.5);
  rock.dispose();
  leaves.dispose();
  source.dispose();
});

describe('windOffset', () => {
  it('does not move vertices with zero sway weight', () => {
    for (const t of [0, 0.7, 3.1, 10]) expect(windOffset(w, 12, -40, 0, 0, t, w.treeAmpM)).toEqual([0, 0, 0]);
  });

  it('bends along the wind direction, bounded by the amplitude', () => {
    let max = 0;
    for (let t = 0; t < 20; t += 0.05) {
      const [x, y, z] = windOffset(w, 0, 0, 1, 0, t, w.treeAmpM);
      expect(y).toBe(0);
      expect(Math.abs(x * w.dirZ - z * w.dirX)).toBeLessThan(1e-9); // parallel to (dirX, dirZ)
      max = Math.max(max, Math.hypot(x, z));
    }
    expect(max).toBeGreaterThan(w.treeAmpM * 0.8);
    expect(max).toBeLessThanOrEqual(w.treeAmpM * 1.36);
  });

  it('puts trees at different places out of phase', () => {
    const a = windOffset(w, 0, 0, 1, 0, 2, w.treeAmpM)[0];
    const b = windOffset(w, 30, 17, 1, 0, 2, w.treeAmpM)[0];
    expect(Math.abs(a - b)).toBeGreaterThan(0.01);
  });

  it('adds a small flutter for leaf cards', () => {
    let max = 0;
    for (let t = 0; t < 5; t += 0.01)
      max = Math.max(max, Math.abs(windOffset(w, 0, 0, 0, 1, t, w.treeAmpM)[0]));
    expect(max).toBeGreaterThan(0);
    expect(max).toBeLessThanOrEqual(w.flutterAmpM + 1e-9);
  });
});
