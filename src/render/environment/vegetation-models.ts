/**
 * Loads the Blender vegetation GLB once and turns every node into drawable parts with vegetation materials
 * (wind, translucency, foliage normals). Shared by the tree scatter and the ground cover. Spec: docs/specs/vegetation.md.
 */
import {
  Matrix4,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Node,
  type Object3D,
  type Vector3,
} from 'three/webgpu';
import { loadModel } from './packed-model';
import { VEGETATION_CONFIG, type VegetationConfig } from '@/config/vegetation';
import { createVegetationMaterial } from './wind';
import { visibleTree } from './tree-clearance';

/** One drawable part of a model (a glTF primitive), geometry in the model's root space. */
export interface ModelPart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}
/** Node name → parts. */
export type VegetationModels = ReadonlyMap<string, readonly ModelPart[]>;

/** Nodes that should not sway (rocks) get plain materials even if they carry colours. */
const isStatic = (node: string) => /^(Rock|Stump|Limb)_/.test(node);
/** Main sway amplitude per node; trees use wind.treeAmpM. */
const ampFor = (node: string, cfg: VegetationConfig): number =>
  node.startsWith('Tree_')
    ? cfg.wind.treeAmpM
    : cfg.wind.grassAmpM * (node.startsWith('Grass_') ? 0.32 : 0.75);

function partsOf(
  root: Object3D,
  node: string,
  cfg: VegetationConfig,
  sunDir: Vector3,
  weather?: Node<'vec3'>,
): ModelPart[] {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const parts: ModelPart[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
    g.computeBoundingBox();
    const color = g.getAttribute('color');
    const sway = !isStatic(node) && color ? (color.itemSize === 4 ? 4 : 3) : null;
    const material = createVegetationMaterial(m.material as Material, {
      crownHeight: node.startsWith('Tree_') ? g.boundingBox?.max.y : undefined,
      standIn: node.endsWith('_Far'),
      grass: /^(Grass|Fern)_/.test(node),
      wind: cfg.wind,
      ampM: ampFor(node, cfg),
      swayItemSize: sway,
      translucency: cfg.translucency,
      sunDir,
      weather,
    });
    if (node.startsWith('Tree_')) material.maskNode = visibleTree;
    parts.push({ geometry: g, material });
  });
  return parts;
}

export async function loadVegetationModels(
  sunDir: Vector3,
  cfg: VegetationConfig = VEGETATION_CONFIG,
  weather?: Node<'vec3'>,
): Promise<VegetationModels> {
  const scene = (await loadModel(cfg.modelUrl)).scene;
  const out = new Map<string, ModelPart[]>();
  for (const child of [...scene.children]) {
    child.position.set(0, 0, 0); // objects are laid out side by side in Blender
    out.set(child.name, partsOf(child, child.name, cfg, sunDir, weather));
  }
  // Preview uses the two primary baked crowns at both distances.
  for (const name of ['Tree_Pine', 'Tree_Broadleaf']) {
    const far = out.get(name + '_Far');
    if (!out.has(name) && far) out.set(name, far);
  }
  if (cfg.modelUrl.endsWith('vegetation-01.glb')) {
    for (const [name, original] of [
      ['Tree_Broadleaf_C_Far', 'Tree_Broadleaf_Far'],
      ['Tree_Broadleaf_E_Far', 'Tree_Broadleaf_B_Far'],
      ['Bush_B', 'Bush_A'],
    ] as const) {
      const parts = out.get(original);
      if (parts) out.set(name, parts);
    }
  }
  for (const suffix of ['B', 'C', 'E']) {
    const tree = 'Tree_Broadleaf_' + suffix;
    const garden = out.get(tree) ?? out.get(tree + '_Far');
    if (garden) out.set('Garden_' + suffix, garden);
  }
  return out;
}

/** Lazily loads once; every caller gets the same promise. */
export function lazyVegetationModels(
  sunDir: Vector3,
  cfg: VegetationConfig = VEGETATION_CONFIG,
  weather?: Node<'vec3'>,
  onUpgrade?: (models: VegetationModels) => void,
): () => Promise<VegetationModels> {
  let p: Promise<VegetationModels> | null = null;
  const load = async () => {
    if (import.meta.env.PROD && cfg.modelUrl === VEGETATION_CONFIG.modelUrl) {
      return loadVegetationModels(sunDir, { ...cfg, modelUrl: '/assets/models/vegetation-01.glb' }, weather);
    }
    const full = () => loadVegetationModels(sunDir, cfg, weather);
    if (!onUpgrade || cfg.modelUrl !== VEGETATION_CONFIG.modelUrl) return full();
    const preview = { ...cfg, modelUrl: '/assets/models/vegetation-preview.glb' };
    try {
      const fast = await loadVegetationModels(sunDir, preview, weather);
      void full()
        .then(onUpgrade)
        .catch((err: unknown) => console.warn('Retaining preview woodland', err));
      return fast;
    } catch {
      return full();
    }
  };
  return () => (p ??= load());
}

export function disposeVegetationModels(models: VegetationModels): void {
  const maps = new Set<import('three/webgpu').Texture>();
  for (const parts of new Set(models.values())) {
    for (const p of parts) {
      p.geometry.dispose();
      const material = p.material as import('three/webgpu').MeshStandardNodeMaterial;
      for (const map of [material.map, material.normalMap, material.roughnessMap]) {
        if (map) maps.add(map);
      }
      p.material.dispose();
    }
  }
  maps.forEach((m) => m.dispose());
}
