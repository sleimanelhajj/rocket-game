/**
 * Instanced trees and rocks. Placement is pure (scatter-placement.ts); models come from the shared vegetation GLB
 * (vegetation-models.ts). Trees: full model near the focus, crossed-card stand-in beyond (vegetation.md §3.1).
 * Spec: docs/specs/scatter.md.
 */
import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { SCATTER_CONFIG, SCATTER_LEVELS, type ScatterConfig, type ScatterKind } from '@/config/scatter';
import { VEGETATION_CONFIG, VEGETATION_LEVELS } from '@/config/vegetation';
import type { GraphicsQualitySettings, VegetationLevel } from '@/config/graphics';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import type { IslandWorld } from '@/sim/world/island-world';
import { onCourseSite } from '@/sim/world/target-course';
import { onCivilianSite } from './civilian-plots';
import {
  scatterPlacements,
  scatterTileRect,
  scatterTilesAround,
  selectScatterAround,
  type ScatterInstance,
} from './scatter-placement';
import type { FocusPoint } from './types';
import { createDistantCanopy } from './vegetation-canopy';
import { nearTreeBatches, splitByDistance, TREE_GRID_SIDE } from './vegetation-lod';
import type { ModelPart, VegetationModels } from './vegetation-models';
import { alternateTree, crownWidth, treeDesign, treeTint } from './vegetation-variation';

// Wind moves vertices after instancing. Include both sway harmonics and flutter in world space.
const WIND_MARGIN_M = 1.35 * VEGETATION_CONFIG.wind.treeAmpM + VEGETATION_CONFIG.wind.flutterAmpM;

/** One InstancedMesh per model part per batch, reused across refills. */
function createPartMeshes(parts: readonly ModelPart[], capacity: number, castShadows: boolean): InstancedMesh[] {
  return parts.map((part) => {
    const mesh = new InstancedMesh(part.geometry, part.material, capacity);
    mesh.count = 0;
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    mesh.name = 'scatter';
    return mesh;
  });
}

function fillMeshes(meshes: readonly InstancedMesh[], instances: readonly ScatterInstance[], colorJitter: number): void {
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const pos = new Vector3();
  const scl = new Vector3();
  const tint = new Color();
  for (const mesh of meshes) {
    mesh.count = instances.length;
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) continue;
    instances.forEach((p, i) => {
      const width = p.scale * (p.kind === 'rock' ? 1 : crownWidth(p.x, p.z));
      m.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yawRad), scl.set(width, p.scale, width));
      mesh.setMatrixAt(i, m);
      if (p.kind === 'rock') tint.setScalar(1);
      else tint.setRGB(...treeTint(p.shade));
      mesh.setColorAt(i, tint.multiplyScalar(1 + p.shade * colorJitter));
    });
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += WIND_MARGIN_M;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

interface ScatterDesign {
  near: InstancedMesh[][];
  far: InstancedMesh[];
}

function fillDesign(
  design: ScatterDesign, trees: ScatterInstance[], focus: FocusPoint, lod: number, jitter: number,
): void {
  if (!design.far.length) {
    fillMeshes(design.near[0] ?? [], trees, jitter);
    return;
  }
  const { near, far } = splitByDistance(trees, focus, lod);
  const cells = nearTreeBatches(near, focus, lod);
  design.near.forEach((batch, i) => fillMeshes(batch, cells[i] ?? [], jitter));
  fillMeshes(design.far, far, jitter);
}

/** Owns the scatter group; loads models on first need, places tiles around the focus (scatter.md §2.3). */
export interface ScatterLayer {
  readonly group: Group;
  setQuality(g: GraphicsQualitySettings): void;
  replaceModels(models: VegetationModels): void;
  setWorld(world: IslandWorld, focus: FocusPoint): void;
  update(focus: FocusPoint): void;
  /** Instances currently drawn (all kinds). */
  instanceCount(): number;
  dispose(): void;
}

export function createScatterLayer(
  world: IslandWorld,
  initialFocus: FocusPoint,
  loadModels: () => Promise<VegetationModels>,
  cfg: ScatterConfig = SCATTER_CONFIG,
): ScatterLayer {
  const group = new Group();
  group.name = 'scatter';
  let models: VegetationModels | null = null;
  let loading: Promise<void> | null = null;
  let level: VegetationLevel = 'off';
  let disposed = false;
  let focus = initialFocus;
  /** Focus at the last refill; null = refill needed. */
  let filledAt: FocusPoint | null = null;
  let coveredAt: FocusPoint | null = null;
  let drawn = 0;
  let canopy: ReturnType<typeof createDistantCanopy> | undefined;
  // All species share a ceiling, even when the layer only draws a subset of the models.
  const maxPlacementM = Math.max(...SCATTER_CONFIG.kinds.map((k) => k.maxHeightM), ...cfg.kinds.map((k) => k.maxHeightM));
  let recovering = false;
  const tiles = new Map<string, ScatterInstance[]>();
  /** Per kind: full-detail meshes and stand-in meshes (empty when the kind has no stand-in). */
  const meshes = new Map<ScatterKind, ScatterDesign[]>();

  // Longer sight lines on the streamed highland course.
  const profile = () => {
    const base = SCATTER_LEVELS[level];
    if (level === 'off' || level === 'low' || !world.targets?.length) return base;
    return {
      ...base,
      nearM: base.nearM * 1.68,
      farM: base.farM * 1.45,
      maxInstances: base.maxInstances * 3,
    };
  };
  const clearMeshes = (): void => {
    for (const designs of meshes.values()) {
      for (const { near, far } of designs) for (const m of [...near.flat(), ...far]) m.dispose();
    }
    canopy?.dispose();
    canopy = undefined;
    meshes.clear();
    group.clear();
    drawn = 0;
  };
  const placeTile = (ti: number, tj: number): ScatterInstance[] => {
    const key = `${ti},${tj}`;
    let tile = tiles.get(key);
    if (!tile) {
      const hf = world.heightfield;
      tile = scatterPlacements(hf, {
        seaLevelM: world.seaLevel,
        countryside: true,
        launchPad: world.launchPad,
        kinds: cfg.kinds,
        padClearanceM: cfg.padClearanceM,
        tierDensity: SCATTER_LEVELS[level].density,
        layers: TERRAIN_MATERIAL_CONFIG,
        clump: { seed: cfg.clumpSeed, low: cfg.clumpLow, high: cfg.clumpHigh },
        rect: scatterTileRect(ti, tj, cfg.tileM, hf.halfExtentM),
      });
      const sites = world.targets;
      if (sites?.length)
        tile = tile.filter(
          (p) =>
            !onCourseSite(sites, p.x, p.z) && !onCivilianSite(p.x, p.z) && !world.roadClearance?.(p.x, p.z),
        );
      tiles.set(key, tile);
    }
    return tile;
  };
  /** Initial and near tiles normally fill immediately. A return from altitude always streams. */
  const refresh = (firstFill: boolean): void => {
    const lv = profile();
    if (!models || lv.density <= 0) return;
    const excess = Math.max(0, focus.y - world.seaLevel - maxPlacementM);
    const overhead = !!world.targets?.length && level !== 'low' && models.has('Tree_Pine_E')
      && focus.y > world.seaLevel + 180 && focus.y < world.seaLevel + 6920;
    if (overhead) {
      canopy ??= createDistantCanopy(group);
      canopy.update(world, focus);
    } else canopy?.reset();
    if (excess >= lv.farM) {
      if (group.visible && (filledAt || !recovering)) {
        for (const designs of meshes.values()) {
          for (const { near, far } of designs) for (const mesh of [...near.flat(), ...far]) mesh.visible = false;
        }
        filledAt = coveredAt = null;
        drawn = 0;
        recovering = true;
      }
      group.visible = overhead;
      return;
    }
    group.visible = true;
    const moved = filledAt ? Math.hypot(focus.x - filledAt.x, focus.y - filledAt.y, focus.z - filledAt.z) : Infinity;
    if (coveredAt && focus.x === coveredAt.x && focus.z === coveredAt.z && moved < cfg.refreshMoveM) return;
    const radius = Math.sqrt(lv.farM * lv.farM - excess * excess);
    const around = scatterTilesAround(focus.x, focus.z, radius, cfg.tileM, world.halfExtent);
    const wanted: ScatterInstance[][] = [];
    let placed = 0;
    for (const t of around) {
      const key = `${t.ti},${t.tj}`;
      const have = tiles.get(key);
      if (have) wanted.push(have);
      else if (placed < cfg.tilesPerFrame || (!recovering && (firstFill || t.d <= lv.nearM + cfg.tileM))) {
        wanted.push(placeTile(t.ti, t.tj));
        placed++;
      }
    }
    // A partially streamed area must be visited again, even after the focus stops moving.
    coveredAt = wanted.length === around.length ? { ...focus } : null;
    if (coveredAt && excess === 0) recovering = false;
    if (tiles.size > around.length * 1.5) {
      const keep = new Set(around.map((t) => `${t.ti},${t.tj}`));
      for (const key of tiles.keys()) {
        if (tiles.size <= keep.size * 1.5) break;
        if (!keep.has(key)) tiles.delete(key);
      }
    }
    if (moved < cfg.refreshMoveM && placed === 0) return;
    const picked = selectScatterAround(wanted, focus.x, focus.z, lv.nearM, lv.farM, lv.maxInstances, excess);
    const lod = VEGETATION_LEVELS[level].lodDistanceM;
    for (const k of cfg.kinds) {
      const designs = meshes.get(k.kind);
      if (!designs) continue;
      const byDesign = designs.map((): ScatterInstance[] => []);
      for (const p of picked) {
        if (p.kind !== k.kind) continue;
        const index = designs.length === 6 ? treeDesign(p, world.seaLevel)
          : designs.length > 1 && alternateTree(p) ? 1 : 0;
        byDesign[index]?.push(p);
      }
      designs.forEach((design, i) => fillDesign(design, byDesign[i] ?? [], focus, lod, cfg.colorJitter));
    }
    drawn = picked.length;
    filledAt = { ...focus };
  };
  const rebuild = (reuseTiles = false): void => {
    clearMeshes();
    if (!reuseTiles) tiles.clear();
    group.userData.woodlandReady = !!models?.has('Tree_Pine_E');
    filledAt = null;
    coveredAt = null;
    const lv = profile();
    if (!models || lv.density <= 0) return;
    for (const k of cfg.kinds) {
      const parts = (name: string | undefined): readonly ModelPart[] => (name ? (models?.get(name) ?? []) : []);
      const make = (name: string, standIn?: string): ScatterDesign => {
        const capacityLimit = SCATTER_LEVELS[level].maxInstances * 3;
        const far = createPartMeshes(parts(standIn), capacityLimit, lv.castShadows);
        const side = far.length ? TREE_GRID_SIDE : 1;
        const cellM = (2 * VEGETATION_LEVELS[level].lodDistanceM) / side;
        // One tree per placement grid square, including a straddling square at either edge.
        const capacity = far.length ? (Math.ceil(cellM / k.spacingM) + 2) ** 2 : capacityLimit;
        const near = Array.from({ length: side ** 2 }, () => createPartMeshes(parts(name), capacity, lv.castShadows));
        group.add(...near.flat(), ...far);
        return { near, far };
      };
      const designs = [make(k.node, k.farNode)];
      if (level !== 'low' && k.farNode) {
        for (const suffix of ['_B', '_C', '_D', '_E', '_F']) {
          const name = k.node + suffix;
          if (parts(name).length && parts(name + '_Far').length) designs.push(make(name, name + '_Far'));
        }
      } else if (k.kind === 'rock' && parts('Rock_B').length) {
        designs.push(make('Rock_B'));
      }
      meshes.set(k.kind, designs);
    }
    refresh(true);
  };
  const ensureLoaded = (): void => {
    if (models || loading) return;
    loading = loadModels()
      .then((m) => {
        if (disposed || models) return;
        models = m;
        rebuild();
      })
      .catch((err: unknown) => console.warn('Vegetation models unavailable, no trees/rocks:', err));
  };

  return {
    group,
    replaceModels(next) {
      if (disposed) return;
      models = next;
      rebuild(true);
    },
    setWorld(next, f) {
      world = next;
      canopy?.reset();
      focus = f;
      tiles.clear();
      filledAt = null;
      coveredAt = null;
      // Keep the mesh allocations. The next update streams the new placement tiles.
      for (const child of group.children) if (child.name === 'scatter') child.visible = false;
      drawn = 0;
    },
    setQuality(g) {
      if (level === g.vegetation) return;
      level = g.vegetation;
      if (SCATTER_LEVELS[level].density > 0) ensureLoaded();
      rebuild();
    },
    update(f) {
      focus = f;
      refresh(false);
    },
    instanceCount: () => drawn,
    dispose() {
      disposed = true;
      clearMeshes(); // models are shared (vegetation-models.ts) and disposed by the environment
      tiles.clear();
    },
  };
}
