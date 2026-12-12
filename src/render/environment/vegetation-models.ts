/**
 * Loads the Blender vegetation GLB once and turns every node into drawable parts with vegetation materials
 * (wind, translucency, foliage normals). Shared by the tree scatter and the ground cover. Spec: docs/specs/vegetation.md.
 */
import { Matrix4, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEGETATION_CONFIG, type VegetationConfig } from '@/config/vegetation';
import { createVegetationMaterial } from './wind';
import { visibleTree } from './tree-clearance';
import type { Direction3 } from './sun-direction';

/** One drawable part of a model (a glTF primitive), geometry in the model's root space. */
export interface ModelPart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}
/** Node name → parts. */
export type VegetationModels = ReadonlyMap<string, readonly ModelPart[]>;

/** Nodes that should not sway (rocks) get plain materials even if they carry colours. */
const STATIC_NODES = new Set(['Rock_A']);
/** Main sway amplitude per node; trees use wind.treeAmpM. */
const ampFor = (node: string, cfg: VegetationConfig): number =>
  node === 'Grass_A' ? cfg.wind.grassAmpM : node === 'Bush_A' ? cfg.wind.grassAmpM : cfg.wind.treeAmpM;

function partsOf(root: Object3D, node: string, cfg: VegetationConfig, sunDir: Direction3): ModelPart[] {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const parts: ModelPart[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
    const color = g.getAttribute('color');
    const sway = !STATIC_NODES.has(node) && color ? (color.itemSize === 4 ? 4 : 3) : null;
    const material = createVegetationMaterial(m.material as Material, {
      wind: cfg.wind,
      ampM: ampFor(node, cfg),
      swayItemSize: sway,
      translucency: cfg.translucency,
      sunDir,
    });
    if (node.startsWith('Tree_')) material.maskNode = visibleTree;
    parts.push({ geometry: g, material });
  });
  return parts;
}

export async function loadVegetationModels(
  sunDir: Direction3,
  cfg: VegetationConfig = VEGETATION_CONFIG,
): Promise<VegetationModels> {
  const scene = (await new GLTFLoader().loadAsync(cfg.modelUrl)).scene;
  const out = new Map<string, ModelPart[]>();
  for (const child of [...scene.children]) {
    child.position.set(0, 0, 0); // objects are laid out side by side in Blender
    out.set(child.name, partsOf(child, child.name, cfg, sunDir));
  }
  return out;
}

/** Lazily loads once; every caller gets the same promise. */
export function lazyVegetationModels(sunDir: Direction3, cfg: VegetationConfig = VEGETATION_CONFIG): () => Promise<VegetationModels> {
  let p: Promise<VegetationModels> | null = null;
  return () => (p ??= loadVegetationModels(sunDir, cfg));
}

export function disposeVegetationModels(models: VegetationModels): void {
  for (const parts of models.values()) {
    for (const p of parts) {
      p.geometry.dispose();
      p.material.dispose();
    }
  }
}
