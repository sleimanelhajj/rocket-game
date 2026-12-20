/**
 * Grass tufts and bushes around the focus (camera-centred 32 m cells, placed lazily). Spec: docs/specs/vegetation.md §3.5.
 * Placement is pure (ground-cover-placement.ts); models come from the shared vegetation GLB.
 */
import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type PerspectiveCamera,
} from 'three/webgpu';
import { onStrip } from './drone-runway';
import { VegetationView, uploadVegetation } from './vegetation-view';
import {
  VEGETATION_CONFIG,
  VEGETATION_LEVELS,
  type GroundCoverKind,
  type VegetationConfig,
} from '@/config/vegetation';
import type { GraphicsQualitySettings, VegetationLevel } from '@/config/graphics';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import type { IslandWorld } from '@/sim/world/island-world';
import { onCourseSite } from '@/sim/world/target-course';
import { onCivilianSite } from './civilian-plots';
import {
  groundCoverCellsAround,
  groundCoverPlacements,
  type GroundCoverInstance,
} from './ground-cover-placement';
import type { FocusPoint } from './types';
import type { VegetationModels } from './vegetation-models';
import { hash01 } from './scatter-placement';
import { dryGrass, plantDesign, shrubBank, meadowPatch } from './vegetation-variation';

export interface GroundCoverLayer {
  readonly group: Group;
  setQuality(g: GraphicsQualitySettings): void;
  replaceModels(models: VegetationModels): void;
  setWorld(world: IslandWorld): void;
  setRunway(active: boolean): void;
  update(focus: FocusPoint, camera?: PerspectiveCamera): void;
  instanceCount(): number;
  dispose(): void;
}

/** Also applies to cold starts, model refinements and world switches. */
const CELLS_PER_FRAME = 6;
const COLOR_JITTER = 0.15;
const STRAW_RGB = [1.62, 1.13, 0.89] as const;
const STRAW_SCALE = [0.83, 1.13, 0.83] as const;
const BUSH_WIDTH = 1.08;
const BUSH_SINK_M = 0.16;
const GRASS_SPACING_M = 0.74;
const GRASS_GRID = 3;

/** Blender's undergrowth() appends fourteen fine blades after the curved
 * fronds. At a distance each frond fits on one quad. Keep its UVs, exposure,
 * normals and sway, dropping just its middle bend and the subpixel blades. */
export function distantSward(source: BufferGeometry) {
  const index = source.index;
  if (!index) return;
  const cards = (index.count - 14 * 9) / 12;
  if (!Number.isInteger(cards) || cards < 3 || cards > 12) return;
  const indices: number[] = [];
  for (let card = 0; card < cards; card++) {
    const i = card * 12;
    if (index.getX(i + 2) !== index.getX(i + 7) || index.getX(i + 5) !== index.getX(i + 6)) return;
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 8);
    const d = index.getX(i + 11);
    indices.push(a, b, c, a, c, d);
  }
  return source.clone().setIndex(indices);
}

function grassBatch(dx: number, dz: number, radius: number) {
  const cell = (d: number) =>
    Math.min(GRASS_GRID - 1, Math.max(0, Math.floor((d / radius + 1) * (GRASS_GRID / 2))));
  return cell(dx) + GRASS_GRID * cell(dz);
}

/** Reuse the immutable yaw quaternion and tint inputs until the cell is evicted. */
function preparePlant(p: GroundCoverInstance, pad: IslandWorld['launchPad']) {
  const { x, y, z, kind, scale } = p;
  return {
    x,
    y,
    z,
    kind,
    scale,
    dry: dryGrass(p),
    model: plantDesign(p),
    patch: meadowPatch(p),
    edgeScale: kind === 'grass' ? 0.59 + meadowEdge(Math.hypot(x - pad.x, z - pad.z)) * 0.34 : 1,
    persistence: hash01(Math.floor(x * 5), Math.floor(z * 5), 727),
    tint: 1 + p.shade * COLOR_JITTER,
    rotationY: Math.sin(p.yawRad / 2),
    rotationW: Math.cos(p.yawRad / 2),
  };
}
type PlantCell = ReturnType<typeof preparePlant>[];

export function meadowEdge(distanceM: number) {
  const t = Math.min(1, Math.max(0, (distanceM - 32) / 25));
  return 0.35 + 0.65 * t * t * (3 - 2 * t);
}

/** Scale multiplier: 1 inside, → 0 over the last `fadeFraction` of the radius. Pure. */
export function groundCoverFade(d: number, radiusM: number, fadeFraction: number): number {
  if (d >= radiusM) return 0;
  const start = radiusM * (1 - fadeFraction);
  if (d <= start) return 1;
  const t = (d - start) / (radiusM - start);
  return 1 - t * t * (3 - 2 * t);
}

export function createGroundCoverLayer(
  world: IslandWorld,
  loadModels: () => Promise<VegetationModels>,
  cfg: VegetationConfig = VEGETATION_CONFIG,
  markerRadiusM = ENVIRONMENT_CONFIG.launchPad.markerRadiusM,
): GroundCoverLayer {
  const gc = cfg.groundCover;
  const group = new Group();
  group.name = 'ground-cover';
  let models: VegetationModels | null = null;
  let loading: Promise<void> | null = null;
  let level: VegetationLevel = 'off';
  let disposed = false;
  let focus: FocusPoint | null = null;
  let filledAt: FocusPoint | null = null;
  let coveredAt: FocusPoint | null = null;
  let drawn = 0;
  let runway = false;
  const cells = new Map<string, PlantCell>();
  let denseGrid = false;
  const meshes = new Map<string, InstancedMesh[][]>();
  const batches: InstancedMesh[] = [];
  const meadowBatches: InstancedMesh[] = [];
  let shrubCount = 0;
  const view = new VegetationView();
  const distant = new Map<string, InstancedMesh>();
  let readyCells: PlantCell[] = [];
  // Main sway, secondary harmonic and flutter displace vertices after instancing.
  const windMargin = 1.35 * cfg.wind.grassAmpM + cfg.wind.flutterAmpM;
  const plantKinds = gc.kinds.map((k) =>
    k.kind === 'grass'
      ? { ...k, spacingM: GRASS_SPACING_M, density: 0.98 }
      : { ...k, spacingM: 3.4, density: 0.66 },
  );

  const radius = (k: GroundCoverKind): number => {
    const r = VEGETATION_LEVELS[level].radiusM[k];
    return k === 'grass' && models?.has('Grass_B') ? r * 1.46 : r;
  };
  const maxRadius = (): number => Math.max(...gc.kinds.map((k) => radius(k.kind)));

  const clearMeshes = (): void => {
    for (const mesh of distant.values()) mesh.geometry.dispose();
    distant.clear();
    readyCells = [];
    for (const mesh of batches) mesh.dispose();
    batches.length = 0;
    meadowBatches.length = 0;
    shrubCount = 0;
    meshes.clear();
    group.clear();
    drawn = 0;
  };
  const build = (): void => {
    // Placement is independent of quality. Only the detailed library changes
    // the jitter grid and pad margin, so it needs a new set of plant cells.
    const nextGrid = !!models?.has('Grass_B');
    clearMeshes();
    if (denseGrid !== nextGrid) cells.clear();
    denseGrid = nextGrid;
    filledAt = null;
    coveredAt = null;
    if (!models || maxRadius() <= 0) return;
    for (const [name, parts] of models) {
      if (!/^(Grass|Fern|Bush|Stump|Limb)_/.test(name)) continue;
      // Only the four dense swards justify extra draws. One root per jitter square,
      // allowing for a partial square on both edges of each camera-relative cell.
      const tiled = models.has('Grass_B') && /^Grass_[ABCD]$/.test(name);
      const cellM = (2 * radius('grass')) / GRASS_GRID;
      const defaultCapacity = /^(Grass|Fern)_/.test(name)
        ? gc.maxInstances
        : Math.ceil(((2 * maxRadius()) / 3.4 + 2) ** 2);
      const capacity = tiled
        ? Math.min(gc.maxInstances, (Math.ceil(cellM / GRASS_SPACING_M) + 2) ** 2)
        : defaultCapacity;
      const cells = Array.from({ length: tiled ? GRASS_GRID ** 2 : 1 }, () =>
        parts.map((part) => {
          const mesh = new InstancedMesh(part.geometry, part.material, capacity);
          mesh.count = 0;
          mesh.visible = false;
          mesh.castShadow = (level === 'high' || level === 'ultra') && /^(Bush|Stump|Limb)_/.test(name);
          mesh.receiveShadow = true;
          mesh.name = 'ground-cover';
          mesh.userData.impactKind = 'grass';
          batches.push(mesh);
          if (/^(Grass|Fern)_/.test(name)) meadowBatches.push(mesh);
          group.add(mesh);
          return mesh;
        }),
      );
      meshes.set(name, cells);
      if (tiled && parts.length === 1) {
        const geometry = distantSward(parts[0]!.geometry);
        if (!geometry) continue;
        const mesh = new InstancedMesh(geometry, parts[0]!.material, gc.maxInstances);
        mesh.count = 0;
        mesh.visible = false;
        mesh.name = 'ground-cover';
        mesh.userData.impactKind = 'grass';
        batches.push(mesh);
        meadowBatches.push(mesh);
        group.add(mesh);
        distant.set(name, mesh);
      }
    }
  };
  const cell = (ci: number, cj: number): PlantCell => {
    const key = `${ci},${cj}`;
    let c = cells.get(key);
    if (!c) {
      c = groundCoverPlacements(world.heightfield, {
        rect: { x0: ci * gc.cellM, z0: cj * gc.cellM, x1: (ci + 1) * gc.cellM, z1: (cj + 1) * gc.cellM },
        seaLevelM: world.seaLevel,
        launchPad: world.launchPad,
        markerRadiusM,
        padClearanceM: denseGrid ? 0.48 : gc.padClearanceM,
        kinds: denseGrid ? plantKinds : gc.kinds,
        layers: TERRAIN_MATERIAL_CONFIG,
        masks: world.masks,
      })
        .filter(
          (p) =>
            p.kind !== 'bush' ||
            !denseGrid ||
            (Math.hypot(p.x - world.launchPad.x, p.z - world.launchPad.z) > markerRadiusM + 8 &&
              shrubBank(p)),
        )
        .map((plant) => preparePlant(plant, world.launchPad));
      const sites = world.targets;
      if (sites?.length)
        c = c.filter(
          (p) =>
            !onCourseSite(sites, p.x, p.z) && !onCivilianSite(p.x, p.z) && !world.roadClearance?.(p.x, p.z),
        );
      cells.set(key, c);
    }
    return c;
  };
  const hide = (): void => {
    group.visible = false;
    for (const mesh of batches) mesh.count = 0;
    drawn = 0;
    filledAt = null;
    coveredAt = null;
  };
  const refresh = (changedView = false): void => {
    if (!models || !focus || meshes.size === 0) return;
    const f = focus;
    // Placement uses zero jitter. Above rockHeightM no ground can have a positive grass weight.
    if (
      f.y > world.seaLevel + TERRAIN_MATERIAL_CONFIG.rockHeightM + gc.maxFocusHeightM ||
      f.y - world.groundHeightAt(f.x, f.z) > gc.maxFocusHeightM
    ) {
      if (group.visible) hide();
      return;
    }
    group.visible = true;
    if (coveredAt && filledAt && Math.hypot(f.x - filledAt.x, f.z - filledAt.z) < gc.refreshMoveM) {
      if (changedView) fill(readyCells, filledAt, true);
      return;
    }
    const R = maxRadius();
    const around = groundCoverCellsAround(f.x, f.z, R, gc.cellM);
    let computed = 0;
    const ready: PlantCell[] = [];
    for (const c of around) {
      const key = `${c.ci},${c.cj}`;
      const have = cells.get(key);
      if (have) ready.push(have);
      else if (computed < CELLS_PER_FRAME) {
        ready.push(cell(c.ci, c.cj));
        computed++;
      }
    }
    coveredAt = ready.length === around.length ? { ...f } : null;
    if (cells.size > around.length * 2) {
      const keep = new Set(around.map((c) => `${c.ci},${c.cj}`));
      for (const key of cells.keys()) if (!keep.has(key)) cells.delete(key);
    }
    const moved = filledAt ? Math.hypot(f.x - filledAt.x, f.z - filledAt.z) : Infinity;
    // refill when moved far enough, or when new cells arrived (missing ones come in the next frames)
    if (moved < gc.refreshMoveM && computed === 0 && !changedView) return;
    readyCells = ready;
    fill(ready, f);
    filledAt = { ...f };
  };
  const m4 = new Matrix4();
  const q = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  const tint = new Color();
  const fill = (ready: readonly PlantCell[], f: FocusPoint, cameraOnly = false): void => {
    // Shrubs have no camera-dependent thinning or detail swap.
    const changed = cameraOnly ? meadowBatches : batches;
    if (!cameraOnly) shrubCount = 0;
    drawn = shrubCount;
    for (const mesh of changed) mesh.count = 0;
    for (const k of gc.kinds) {
      const meadow = k.kind === 'grass';
      if (cameraOnly && !meadow) continue;
      const R = radius(k.kind);
      const outerSq = R * R;
      const patchy = denseGrid;
      const fade = k.kind === 'grass' ? (patchy ? 0.65 : 0.5) : gc.fadeFraction;
      const detail = level === 'ultra' ? 26 : level === 'high' ? 16 : 12;
      let n = 0;
      for (const plants of ready) {
        if (n >= gc.maxInstances) break;
        for (const p of plants) {
          if (n >= gc.maxInstances) break;
          if (p.kind !== k.kind) continue;
          if (runway && onStrip(p.x - world.launchPad.x, p.z - world.launchPad.z)) continue;
          const dx = p.x - f.x;
          const dz = p.z - f.z;
          const dSq = dx * dx + dz * dz;
          if (dSq >= outerSq) continue;
          const extent = !patchy ? R : R * (meadow ? 0.59 + 0.41 * p.patch : 0.75 + 0.25 * p.patch);
          const d = Math.sqrt(dSq);
          const s = groundCoverFade(d, extent, fade);
          if (s <= 0) continue;
          // Thin the sparse outer grass by whole clumps before reducing blade width.
          if (patchy && meadow && p.persistence > 0.06 + 0.94 * s) continue;
          const design = meshes.get(p.model) ?? meshes.get(k.node);
          const list = design?.[design.length === 1 ? 0 : grassBatch(dx, dz, R)];
          if (!list?.length) continue;
          // Charge the budget before camera culling to keep roots stable when panning.
          n++;
          if (meadow && !view.visible(p.x, p.y, p.z, 2.5)) continue;
          if (p.dry && !meshes.has('Grass_C')) {
            tint.setRGB(...STRAW_RGB);
            scl.set(...STRAW_SCALE);
          } else {
            tint.setScalar(1);
            const width = p.kind === 'bush' ? BUSH_WIDTH : 1;
            scl.set(width, 1, width);
          }
          if (meadow) {
            // Shorten the blades near concrete, retaining enough height for an upright silhouette.
            scl.y *= p.edgeScale * (0.72 + 0.64 * p.patch);
            scl.x *= 0.78;
            scl.z *= 0.78;
            // Distant swards pick up more straw colour as the darker stems disappear.
            tint.r *= 1.0 + 0.62 * (1 - s);
            tint.g *= 1.0 + 0.13 * (1 - s);
          }
          tint.multiplyScalar(p.tint);
          const root = p.kind === 'bush' ? BUSH_SINK_M * p.scale * s : 0;
          m4.compose(
            pos.set(p.x, p.y - root, p.z),
            q.set(0, p.rotationY, 0, p.rotationW),
            scl.multiplyScalar(p.scale * (meadow ? Math.sqrt(s) : s)),
          );
          const proxy =
            meadow && view.distanceSq(p.x, p.y, p.z) > (detail + 8 * p.persistence) ** 2
              ? distant.get(p.model)
              : undefined;
          if (proxy) {
            proxy.setMatrixAt(proxy.count, m4);
            proxy.setColorAt(proxy.count++, tint);
          } else
            for (const mesh of list) {
              mesh.setMatrixAt(mesh.count, m4);
              mesh.setColorAt(mesh.count++, tint);
            }
          if (!meadow) shrubCount++;
          drawn++;
        }
      }
    }
    for (const mesh of changed) uploadVegetation(mesh, windMargin);
  };
  const ensureLoaded = (): void => {
    if (models || loading) return;
    loading = loadModels()
      .then((m) => {
        if (disposed || models) return;
        models = m;
        build();
        refresh();
      })
      .catch((err: unknown) => console.warn('Vegetation models unavailable, no ground cover:', err));
  };

  return {
    group,
    replaceModels(next) {
      if (disposed) return;
      models = next;
      build();
      refresh();
    },
    setRunway(active) {
      if (runway === active) return;
      runway = active;
      filledAt = null;
      coveredAt = null;
    },
    setWorld(next) {
      world = next;
      readyCells = [];
      focus = null;
      cells.clear();
      hide();
    },
    setQuality(g) {
      if (level === g.vegetation) return;
      level = g.vegetation;
      if (maxRadius() > 0) ensureLoaded();
      build();
      refresh();
    },
    update(f, camera) {
      focus = f;
      refresh(view.update(camera));
    },
    instanceCount: () => drawn,
    dispose() {
      disposed = true;
      clearMeshes();
      cells.clear();
    },
  };
}
