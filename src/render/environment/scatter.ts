/**
 * Instanced trees and rocks. Placement is pure (scatter-placement.ts); models come from the shared vegetation GLB
 * (vegetation-models.ts). Trees: full model near the focus, crossed-card stand-in beyond (vegetation.md §3.1).
 * Spec: docs/specs/scatter.md.
 */
import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type PerspectiveCamera,
} from 'three/webgpu';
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
import { plantTrees } from './tree-strikes';
import { nearTreeBatches, TREE_GRID_SIDE } from './vegetation-lod';
import { VegetationView, uploadVegetation } from './vegetation-view';
import type { ModelPart, VegetationModels } from './vegetation-models';
import { alternateTree, crownWidth, treeDesign, treeTint } from './vegetation-variation';

// Wind moves vertices after instancing. Include both sway harmonics and flutter in world space.
const WIND_MARGIN_M = 1.35 * VEGETATION_CONFIG.wind.treeAmpM + VEGETATION_CONFIG.wind.flutterAmpM;
const CASTER_RADIUS_M = 185;
const STREAM_BATCH = 6;

/** One InstancedMesh per model part per batch, reused across refills. */
function createPartMeshes(
  parts: readonly ModelPart[],
  capacity: number,
  castShadows: boolean,
): InstancedMesh[] {
  return parts.map((part) => {
    const mesh = new InstancedMesh(part.geometry, part.material, capacity);
    mesh.count = 0;
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    mesh.name = 'scatter';
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
}

// Each batch receives a new, ordered list of immutable tile roots. Keep only its
// last list, so inactive tiles and disposed batches can be collected.
const lastRoots = new WeakMap<InstancedMesh[], readonly ScatterInstance[]>();

function fillMeshes(
  meshes: InstancedMesh[],
  instances: readonly ScatterInstance[],
  colorJitter: number,
): void {
  if (!meshes.length) return;
  const previous = lastRoots.get(meshes);
  if (
    previous?.length === instances.length &&
    meshes[0]!.visible === instances.length > 0 &&
    instances.every((root, i) => root === previous[i])
  )
    return;
  lastRoots.set(meshes, instances);
  if (!instances.length) {
    for (const mesh of meshes) {
      mesh.count = 0;
      mesh.visible = false;
    }
    return;
  }
  // Species shares vary widely between biomes. Reserve a small typical batch,
  // and grow it without imposing an arbitrary cap on the selected roots.
  for (const [i, old] of meshes.entries()) {
    if (instances.length <= old.instanceMatrix.count) continue;
    const size = 2 ** Math.ceil(Math.log2(instances.length));
    const mesh = new InstancedMesh(old.geometry, old.material, size);
    mesh.castShadow = old.castShadow;
    mesh.receiveShadow = old.receiveShadow;
    mesh.name = old.name;
    mesh.matrixAutoUpdate = false;
    old.parent?.add(mesh);
    old.removeFromParent();
    old.dispose();
    meshes[i] = mesh;
  }
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const pos = new Vector3();
  const scl = new Vector3();
  const tint = new Color();
  instances.forEach((p, i) => {
    const width = p.scale * (p.kind === 'rock' ? 1 : crownWidth(p.x, p.z));
    m.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yawRad), scl.set(width, p.scale, width));
    if (p.kind === 'rock') tint.setScalar(1);
    else tint.setRGB(...treeTint(p.shade));
    tint.multiplyScalar(1 + p.shade * colorJitter);
    for (const mesh of meshes) {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint);
    }
  });
  for (const mesh of meshes) {
    mesh.userData.impactKind = instances[0]?.kind === 'rock' ? 'rock' : 'tree';
    mesh.count = instances.length;
    uploadVegetation(mesh, WIND_MARGIN_M);
    if (mesh.userData.impactKind === 'tree') plantTrees(mesh);
  }
}

interface ScatterDesign {
  near: InstancedMesh[][];
  far: InstancedMesh[];
  shadowed: InstancedMesh[];
  selected: ScatterInstance[];
}

function fillDesign(
  design: ScatterDesign,
  focus: FocusPoint,
  lod: number,
  jitter: number,
  view: VegetationView,
): number {
  const near: ScatterInstance[] = [];
  const far: ScatterInstance[] = [];
  const shadowed: ScatterInstance[] = [];
  for (const p of design.selected) {
    const dSq = (p.x - focus.x) ** 2 + (p.y - focus.y) ** 2 + (p.z - focus.z) ** 2;
    // Retain nearby offscreen casters. At greater distances the matching
    // Blender crowns need neither a second pass nor per-fragment shadow reads.
    const casts = design.shadowed.length && dSq <= CASTER_RADIUS_M ** 2;
    const rock = p.kind === 'rock';
    const visible = view.visible(p.x, p.y + (rock ? 0 : 8), p.z, rock ? 6 : 22);
    if (!casts && !visible) continue;
    const detail = lod * (0.72 + 0.28 * p.keep);
    // The stand-in also supplies a cheap off-camera shadow silhouette.
    if (!design.far.length || (visible && dSq <= detail * detail)) near.push(p);
    else if (casts) shadowed.push(p);
    else far.push(p);
  }
  const cells = design.far.length ? nearTreeBatches(near, focus, lod, Math.sqrt(design.near.length)) : [near];
  design.near.forEach((batch, i) => fillMeshes(batch, cells[i] ?? [], jitter));
  fillMeshes(design.far, far, jitter);
  fillMeshes(design.shadowed, shadowed, jitter);
  return near.length + far.length + shadowed.length;
}

/** Owns the scatter group; loads models on first need, places tiles around the focus (scatter.md §2.3). */
export interface ScatterLayer {
  readonly group: Group;
  setQuality(g: GraphicsQualitySettings): void;
  replaceModels(models: VegetationModels): void;
  setWorld(world: IslandWorld, focus: FocusPoint): void;
  update(focus: FocusPoint, camera?: PerspectiveCamera): void;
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
  const maxPlacementM = Math.max(
    ...SCATTER_CONFIG.kinds.map((k) => k.maxHeightM),
    ...cfg.kinds.map((k) => k.maxHeightM),
  );
  // Jittered roots can extend beyond their source tile by one cell on either axis.
  const tileOverhangM = Math.SQRT2 * Math.max(0, ...cfg.kinds.map((k) => k.spacingM));
  let pendingFrames = 0;
  const tiles = new Map<string, ScatterInstance[]>();
  /** Per kind: full-detail meshes and stand-in meshes (empty when the kind has no stand-in). */
  const meshes = new Map<ScatterKind, ScatterDesign[]>();
  const view = new VegetationView();
  const drawSelection = () => {
    drawn = 0;
    for (const designs of meshes.values()) {
      for (const design of designs)
        drawn += fillDesign(design, focus, VEGETATION_LEVELS[level].lodDistanceM, cfg.colorJitter, view);
    }
  };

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
      for (const { near, far, shadowed } of designs)
        for (const m of [...near.flat(), ...far, ...shadowed]) m.dispose();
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
  /** Cold starts, upgrades and returns from altitude share the nearest-first budget. */
  const refresh = (changedView = false): void => {
    const lv = profile();
    if (!models || lv.density <= 0) return;
    const excess = Math.max(0, focus.y - world.seaLevel - maxPlacementM);
    const overhead =
      !!world.targets?.length &&
      level !== 'low' &&
      models.has('Tree_Pine_B') &&
      focus.y > world.seaLevel + 180 &&
      focus.y < world.seaLevel + 6920;
    if (overhead) {
      canopy ??= createDistantCanopy(group);
      canopy.update(world, focus);
    } else canopy?.reset();
    if (excess >= lv.farM) {
      if (filledAt) {
        for (const child of group.children) if (child.name === 'scatter') child.visible = false;
        filledAt = coveredAt = null;
        drawn = 0;
      }
      group.visible = overhead;
      return;
    }
    group.visible = true;
    const moved = filledAt
      ? Math.hypot(focus.x - filledAt.x, focus.y - filledAt.y, focus.z - filledAt.z)
      : Infinity;
    if (coveredAt && moved < cfg.refreshMoveM) {
      if (changedView) drawSelection();
      return;
    }
    const radius = Math.sqrt(lv.farM * lv.farM - excess * excess);
    const around = scatterTilesAround(focus.x, focus.z, radius, cfg.tileM, world.halfExtent);
    const wanted: ScatterInstance[][] = [];
    let placed = 0;
    let nextDistance = Infinity;
    for (const t of around) {
      const key = `${t.ti},${t.tj}`;
      const have = tiles.get(key);
      if (have) wanted.push(have);
      else if (placed < cfg.tilesPerFrame) {
        wanted.push(placeTile(t.ti, t.tj));
        placed++;
      } else nextDistance = Math.min(nextDistance, t.d);
    }
    // A partially streamed area must be visited again, even after the focus stops moving.
    coveredAt = wanted.length === around.length ? { ...focus } : null;
    if (tiles.size > around.length * 1.5) {
      const keep = new Set(around.map((t) => `${t.ti},${t.tj}`));
      for (const key of tiles.keys()) {
        if (tiles.size <= keep.size * 1.5) break;
        if (!keep.has(key)) tiles.delete(key);
      }
    }
    // Batch outer rings. During a stationary refinement the active foreground
    // stays intact while newly generated tiles accumulate. Always flush the
    // last partial batch, even when the focus stops on the boundary.
    if (moved < cfg.refreshMoveM && !coveredAt && ++pendingFrames < STREAM_BATCH) {
      if (changedView) drawSelection();
      return;
    }
    pendingFrames = 0;
    const picked = selectScatterAround(wanted, focus.x, focus.z, lv.nearM, lv.farM, lv.maxInstances, excess);
    // The cap keeps the nearest roots. Once every missing tile starts beyond
    // that cutoff, generating the rest cannot affect this selection. Revisit
    // on movement exactly as for a completely cached neighbourhood.
    if (!coveredAt && picked.length === lv.maxInstances && nextDistance > tileOverhangM) {
      const limitSq = (nextDistance - tileOverhangM) ** 2;
      if (picked.every((p) => (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 < limitSq))
        coveredAt = { ...focus };
    }
    for (const k of cfg.kinds) {
      const designs = meshes.get(k.kind);
      if (!designs) continue;
      for (const design of designs) design.selected.length = 0;
      for (const p of picked) {
        if (p.kind !== k.kind) continue;
        const index =
          designs.length === 6
            ? treeDesign(p, world.seaLevel)
            : designs.length > 1 && alternateTree(p)
              ? 1
              : 0;
        designs[index]?.selected.push(p);
      }
    }
    drawSelection();
    filledAt = { ...focus };
  };
  const rebuild = (reuseTiles = false): void => {
    clearMeshes();
    if (!reuseTiles) tiles.clear();
    group.userData.woodlandReady = !!models?.has('Tree_Pine_B');
    filledAt = null;
    coveredAt = null;
    const lv = profile();
    if (!models || lv.density <= 0) return;
    for (const k of cfg.kinds) {
      const parts = (name: string | undefined): readonly ModelPart[] =>
        name ? (models?.get(name) ?? []) : [];
      const make = (name: string, standIn?: string): ScatterDesign => {
        const capacityLimit = models?.has('Tree_Pine_E') ? 1024 : SCATTER_LEVELS[level].maxInstances;
        const far = createPartMeshes(parts(standIn), capacityLimit, false);
        for (const mesh of far) mesh.receiveShadow = false;
        const casterCapacity = (Math.ceil((2 * CASTER_RADIUS_M) / k.spacingM) + 2) ** 2;
        const shadowed = lv.castShadows ? createPartMeshes(parts(standIn), casterCapacity, true) : [];
        // The twelve distinct crowns already separate the forest into small
        // batches. Use four quadrants per form instead of sixteen tiny draws.
        const side = !far.length ? 1 : models?.has('Tree_Pine_E') ? 2 : TREE_GRID_SIDE;
        const cellM = (2 * VEGETATION_LEVELS[level].lodDistanceM) / side;
        // One tree per placement grid square, including a straddling square at either edge.
        const capacity = far.length ? (Math.ceil(cellM / k.spacingM) + 2) ** 2 : capacityLimit;
        const near = Array.from({ length: side ** 2 }, () =>
          createPartMeshes(parts(name), capacity, lv.castShadows),
        );
        group.add(...near.flat(), ...far, ...shadowed);
        return { near, far, shadowed, selected: [] };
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
    refresh();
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
    update(f, camera) {
      focus = f;
      refresh(view.update(camera));
    },
    instanceCount: () => drawn,
    dispose() {
      disposed = true;
      clearMeshes(); // models are shared (vegetation-models.ts) and disposed by the environment
      tiles.clear();
    },
  };
}
