/**
 * Instanced trees and rocks. Placement is pure (scatter-placement.ts); models come from the shared vegetation GLB
 * (vegetation-models.ts). Trees: full model near the focus, crossed-card stand-in beyond (vegetation.md §3.1).
 * Spec: docs/specs/scatter.md.
 */
import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { SCATTER_CONFIG, SCATTER_LEVELS, type ScatterConfig, type ScatterKind } from '@/config/scatter';
import { VEGETATION_LEVELS } from '@/config/vegetation';
import type { GraphicsQualitySettings, VegetationLevel } from '@/config/graphics';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import type { SandboxWorld } from '@/sim/world/sandbox-world';
import {
  scatterPlacements,
  scatterTileRect,
  scatterTilesAround,
  selectScatterAround,
  type ScatterInstance,
} from './scatter-placement';
import type { FocusPoint } from './types';
import { splitByDistance } from './vegetation-lod';
import type { ModelPart, VegetationModels } from './vegetation-models';

/** One InstancedMesh per model part, sized for the level's budget; refilled as the focus moves. */
function createPartMeshes(parts: readonly ModelPart[], capacity: number, castShadows: boolean): InstancedMesh[] {
  return parts.map((part) => {
    const mesh = new InstancedMesh(part.geometry, part.material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false; // instances span the whole view; per-instance culling is not worth it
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
    instances.forEach((p, i) => {
      m.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yawRad), scl.setScalar(p.scale));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.setScalar(1 + p.shade * colorJitter));
    });
    mesh.count = instances.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

/** Owns the scatter group; loads models on first need, places tiles around the focus (scatter.md §2.3). */
export interface ScatterLayer {
  readonly group: Group;
  setQuality(g: GraphicsQualitySettings): void;
  update(focus: FocusPoint): void;
  /** Instances currently drawn (all kinds). */
  instanceCount(): number;
  dispose(): void;
}

export function createScatterLayer(
  world: SandboxWorld,
  initialFocus: FocusPoint,
  loadModels: () => Promise<VegetationModels>,
  cfg: ScatterConfig = SCATTER_CONFIG,
): ScatterLayer {
  const group = new Group();
  group.name = 'scatter';
  const hf = world.heightfield;
  let models: VegetationModels | null = null;
  let loading: Promise<void> | null = null;
  let level: VegetationLevel = 'off';
  let disposed = false;
  let focus = initialFocus;
  /** Focus at the last refill; null = refill needed. */
  let filledAt: FocusPoint | null = null;
  let drawn = 0;
  const tiles = new Map<string, ScatterInstance[]>();
  /** Per kind: full-detail meshes and stand-in meshes (empty when the kind has no stand-in). */
  const meshes = new Map<ScatterKind, { near: InstancedMesh[]; far: InstancedMesh[] }>();

  const clearMeshes = (): void => {
    for (const { near, far } of meshes.values()) for (const m of [...near, ...far]) m.dispose();
    meshes.clear();
    group.clear();
    drawn = 0;
  };
  const placeTile = (ti: number, tj: number): ScatterInstance[] => {
    const key = `${ti},${tj}`;
    let tile = tiles.get(key);
    if (!tile) {
      tile = scatterPlacements(hf, {
        seaLevelM: world.seaLevel,
        launchPad: world.launchPad,
        kinds: cfg.kinds,
        padClearanceM: cfg.padClearanceM,
        tierDensity: SCATTER_LEVELS[level].density,
        layers: TERRAIN_MATERIAL_CONFIG,
        clump: { seed: cfg.clumpSeed, low: cfg.clumpLow, high: cfg.clumpHigh },
        rect: scatterTileRect(ti, tj, cfg.tileM, hf.halfExtentM),
      });
      tiles.set(key, tile);
      filledAt = null;
    }
    return tile;
  };
  /** Places missing tiles (all within nearM + one tile at once, the rest a few per frame) and refills. */
  const refresh = (firstFill: boolean): void => {
    const lv = SCATTER_LEVELS[level];
    if (!models || lv.density <= 0) return;
    const around = scatterTilesAround(focus.x, focus.z, lv.farM, cfg.tileM, hf.halfExtentM);
    const wanted: ScatterInstance[][] = [];
    let placed = 0;
    for (const t of around) {
      const key = `${t.ti},${t.tj}`;
      const have = tiles.get(key);
      if (have) wanted.push(have);
      else if (firstFill || t.d <= lv.nearM + cfg.tileM || placed < cfg.tilesPerFrame) {
        wanted.push(placeTile(t.ti, t.tj));
        placed++;
      }
    }
    // forget tiles well outside the radius
    const keep = new Set(around.map((t) => `${t.ti},${t.tj}`));
    for (const key of tiles.keys()) if (!keep.has(key) && tiles.size > keep.size * 1.5) tiles.delete(key);
    const moved = filledAt ? Math.hypot(focus.x - filledAt.x, focus.z - filledAt.z) : Infinity;
    if (moved < cfg.refreshMoveM) return;
    const picked = selectScatterAround(wanted, focus.x, focus.z, lv.nearM, lv.farM, lv.maxInstances);
    const lod = VEGETATION_LEVELS[level].lodDistanceM;
    for (const k of cfg.kinds) {
      const set = meshes.get(k.kind);
      if (!set) continue;
      const mine = picked.filter((p) => p.kind === k.kind);
      if (set.far.length === 0) fillMeshes(set.near, mine, cfg.colorJitter);
      else {
        const { near, far } = splitByDistance(mine, focus.x, focus.z, lod);
        fillMeshes(set.near, near, cfg.colorJitter);
        fillMeshes(set.far, far, cfg.colorJitter);
      }
    }
    drawn = picked.length;
    filledAt = focus;
  };
  const rebuild = (): void => {
    clearMeshes();
    tiles.clear();
    filledAt = null;
    const lv = SCATTER_LEVELS[level];
    if (!models || lv.density <= 0) return;
    for (const k of cfg.kinds) {
      const parts = (name: string | undefined): readonly ModelPart[] => (name ? (models?.get(name) ?? []) : []);
      const near = createPartMeshes(parts(k.node), lv.maxInstances, lv.castShadows);
      const far = createPartMeshes(parts(k.farNode), lv.maxInstances, lv.castShadows);
      meshes.set(k.kind, { near, far });
      group.add(...near, ...far);
    }
    refresh(true);
  };
  const ensureLoaded = (): void => {
    if (models || loading) return;
    loading = loadModels()
      .then((m) => {
        if (disposed) return;
        models = m;
        rebuild();
      })
      .catch((err: unknown) => console.warn('Vegetation models unavailable, no trees/rocks:', err));
  };

  return {
    group,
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
