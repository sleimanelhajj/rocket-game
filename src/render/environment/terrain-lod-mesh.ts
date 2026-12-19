/** Chunked terrain meshes. Spec: docs/specs/terrain-lod.md §2. */
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu';
import { TERRAIN_LOD_CONFIG, type TerrainLodConfig, type TerrainLodLevel } from '@/config/terrain-lod';
import type { Heightfield } from '@/sim/world/heightfield';
import { buildTerrainChunks, chooseLodStride, distanceToChunk, type TerrainChunk } from './terrain-lod';
import type { TerrainRegion } from './terrain-smooth-geometry';
import { buildOverview } from './terrain-overview';
import { depositSource, refreshDeposit } from './terrain-surface';
import type { FocusPoint } from './types';
import type { Crater } from '@/sim/world/craters';
import { carve } from './crater-geometry';

export type ChunkGeometryBuilder = (
  region: TerrainRegion,
  stride: number,
  skirtM: number,
  field: Heightfield,
) => BufferGeometry;

export interface TerrainLod {
  readonly group: Group;
  /** Whole field including unloaded chunks, never below sea level. */
  readonly maxHeightM: number;
  /** Select the active field. The next update attaches only its meshes. */
  setField(field: Heightfield, streaming?: boolean): void;
  setCraters(craters: readonly Crater[]): void;
  update(focus: FocusPoint, clipRadiusM: number): void;
  /** Texture/detail change invalidates both caches and disposes the old material. */
  setLook(build: ChunkGeometryBuilder, material: Material, level: TerrainLodLevel): void;
  refreshSurface(): void;
  triangleCount(): number;
  dispose(): void;
}

interface ChunkState {
  readonly chunk: TerrainChunk;
  readonly contact: boolean;
  mesh: Mesh | null;
  stride: number;
  dirty: boolean;
  /** At most current and previous geometries. */
  readonly cache: Map<number, BufferGeometry>;
}

// Keep a hard count cap as well as a soft clock budget. Always allow one
// queued build to progress, and never defer missing contact geometry.
export const TILE_WORK_MS = 1.5;

function supportsRoadOrBuilding(field: Heightfield, chunk: TerrainChunk) {
  const mask = field.contactVertices;
  if (!mask) return false;
  for (let j = chunk.j0; j <= chunk.j0 + chunk.cells; j++) {
    const start = j * field.verticesPerSide + chunk.i0;
    for (let k = start; k <= start + chunk.cells; k++) if (mask[k]) return true;
  }
  return false;
}

function release(s: ChunkState) {
  s.mesh?.removeFromParent();
  s.mesh = null;
  for (const geometry of s.cache.values()) geometry.dispose();
  s.cache.clear();
  s.stride = 0;
}

export function createTerrainLod(
  hf: Heightfield,
  seaLevelM: number,
  build: ChunkGeometryBuilder,
  material: Material,
  level: TerrainLodLevel,
  initialFocus: FocusPoint,
  cfg: TerrainLodConfig = TERRAIN_LOD_CONFIG,
  progressive = false,
  initialCourse = false,
): TerrainLod {
  const group = new Group();
  group.name = 'terrain';
  let overview: ReturnType<typeof buildOverview> | undefined;
  function closeOverview() {
    overview?.dispose();
    overview = undefined;
  }
  const prepare = (field: Heightfield, streaming: boolean) => {
    // Group four course tiles per draw without changing the underlying 40 m grid.
    const layout =
      progressive && streaming
        ? { ...cfg, chunkCells: field.cellsPerSide % 20 === 0 ? 20 : 10, strides: [1, 2, 5, 10] }
        : cfg;
    const bounds = buildTerrainChunks(field, layout, seaLevelM);
    const maxHeightM = bounds.reduce((y, chunk) => Math.max(y, chunk.maxY), seaLevelM);
    const chunks = bounds.map((chunk): ChunkState => ({
      chunk,
      contact: supportsRoadOrBuilding(field, chunk),
      mesh: null,
      stride: 0,
      dirty: false,
      cache: new Map(),
    }));
    const side = field.cellsPerSide / layout.chunkCells;
    const grid = new Array<ChunkState | undefined>(side * side);
    for (const s of chunks) grid[s.chunk.cj * side + s.chunk.ci] = s;
    return {
      field,
      streaming,
      chunks,
      grid,
      side,
      live: new Set<ChunkState>(),
      maxHeightM,
      layout,
      craters: new Map<ChunkState, Crater[]>(),
    };
  };
  const initial = prepare(hf, initialCourse);
  let alternate: typeof initial | undefined;
  let active = initial;
  let refill = true;
  let settled = false;
  const previous = { x: 0, y: 0, z: 0, radius: 0 };
  const pending: { s: ChunkState; stride: number; d: number }[] = [];

  function setStride(s: ChunkState, stride: number) {
    if (s.dirty) {
      for (const [key, old] of s.cache) {
        if (refreshDeposit(old, s.chunk, key, active.field)) continue;
        old.dispose();
        s.cache.delete(key);
      }
      s.dirty = false;
    }
    let geometry = s.cache.get(stride);
    if (!geometry) {
      const c = s.chunk;
      geometry = build({ i0: c.i0, j0: c.j0, cells: c.cells }, stride, c.skirtM, active.field);
      const bowls = active.craters.get(s);
      if (bowls) carve(geometry, bowls);
      s.cache.set(stride, geometry);
    }
    if (!s.mesh) {
      s.mesh = new Mesh(geometry, material);
      active.live.add(s);
      s.mesh.receiveShadow = s.mesh.castShadow = true;
      s.mesh.matrixAutoUpdate = false;
    } else {
      s.mesh.geometry = geometry;
    }
    if (!s.mesh.parent) group.add(s.mesh);
    for (const [key, g] of s.cache) {
      if (key !== stride && key !== s.stride) {
        g.dispose();
        s.cache.delete(key);
      }
    }
    s.stride = stride;
  }

  function update({ x, y, z }: FocusPoint, radius: number) {
    if (
      !refill &&
      settled &&
      x === previous.x &&
      y === previous.y &&
      z === previous.z &&
      radius === previous.radius
    )
      return;
    previous.x = x;
    previous.y = y;
    previous.z = z;
    previous.radius = radius;
    const { streaming } = active;
    if (streaming) {
      for (const s of active.live) {
        if (distanceToChunk(s.chunk, x, y, z) <= radius + cfg.evictionM) continue;
        active.live.delete(s);
        release(s);
      }
    }
    // Visit only the cells inside the preload disc.
    const { grid, side, field, layout } = active;
    const extent = streaming ? radius + cfg.preloadM : Infinity;
    const bin = field.cellSizeM * layout.chunkCells;
    const first = (p: number) => Math.max(0, Math.ceil((p - extent + field.halfExtentM) / bin) - 1);
    const last = (p: number) => Math.min(side - 1, Math.floor((p + extent + field.halfExtentM) / bin));
    const i0 = first(x),
      i1 = last(x),
      j1 = last(z);
    for (let j = first(z); j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const s = grid[j * side + i];
        if (!s) continue;
        const d = distanceToChunk(s.chunk, x, y, z);
        if (d > extent) continue;
        const near = cfg.distanceNearM * (s.stride === 1 ? 1 + cfg.hysteresis : 1);
        const stride =
          streaming && (s.contact || d <= near)
            ? 1
            : chooseLodStride(
                d,
                active.field.cellSizeM,
                active.layout.strides,
                level,
                s.stride || undefined,
                cfg.hysteresis,
              );
        if (s.dirty || stride !== s.stride || !s.mesh?.parent) pending.push({ s, stride, d });
      }
    }
    pending.sort((a, b) => a.d - b.d);
    let builds = 0;
    const deadline = progressive && pending.length ? performance.now() + TILE_WORK_MS : Infinity;
    settled = true;
    for (const { s, stride, d } of pending) {
      if (s.dirty || !s.cache.has(stride)) {
        // Guarantee native contact geometry immediately, even on teleport/retry.
        const immediate = progressive ? d <= (streaming ? cfg.distanceNearM : 500) : refill;
        if (
          !immediate &&
          (builds >= cfg.maxRebuildsPerFrame || (progressive && builds > 0 && performance.now() >= deadline))
        ) {
          settled = false;
          continue;
        }
        builds++;
      }
      setStride(s, stride);
    }
    if (progressive && !settled && refill) {
      overview = buildOverview(active.field, { x, y, z }, active.layout.chunkCells, material, build, group);
    }
    if (settled) closeOverview();
    else overview?.reveal(active.live);
    pending.length = 0;
    refill = false;
  }

  function clearCaches() {
    closeOverview();
    for (const set of [initial, alternate]) {
      set?.live.forEach(release);
      set?.live.clear();
    }
  }

  // The campaign waits for the first camera radius instead of surveying the whole grid.
  if (!initialCourse) update(initialFocus, Infinity);
  return {
    group,
    get maxHeightM() {
      return active.maxHeightM;
    },
    update,
    setCraters(craters) {
      const { field, layout, grid, side } = active;
      const next = new Map<ChunkState, Crater[]>();
      const bin = field.cellSizeM * layout.chunkCells;
      const cell = (v: number) => Math.floor((v + field.halfExtentM) / bin);
      for (const hit of craters) {
        for (
          let j = Math.max(0, cell(hit.z - hit.radius));
          j <= Math.min(side - 1, cell(hit.z + hit.radius));
          j++
        ) {
          for (
            let i = Math.max(0, cell(hit.x - hit.radius));
            i <= Math.min(side - 1, cell(hit.x + hit.radius));
            i++
          ) {
            const s = grid[j * side + i];
            if (!s) continue;
            const list = next.get(s) ?? [];
            list.push(hit);
            next.set(s, list);
          }
        }
      }
      for (const s of new Set([...active.craters.keys(), ...next.keys()])) {
        const before = active.craters.get(s),
          after = next.get(s);
        if (
          before &&
          after &&
          before.length === after.length &&
          before.every((a, i) => a.x === after[i]!.x && a.z === after[i]!.z && a.radius === after[i]!.radius)
        )
          continue;
        // Keep distant tiles visible while they queue. The old rectangular
        // grid can no longer be refreshed in place after a topology change.
        for (const g of s.cache.values()) depositSource.delete(g);
        s.dirty = s.cache.size !== 0;
        settled = false;
      }
      active.craters = next;
    },
    setField(next, streaming = true) {
      if (next === active.field) return;
      closeOverview();
      group.clear();
      if (next === initial.field) active = initial;
      else {
        if (alternate?.field !== next) {
          alternate?.live.forEach(release);
          alternate = prepare(next, streaming);
        }
        active = alternate;
      }
      refill = true;
    },
    setLook(b, m, l) {
      clearCaches();
      if (material !== m) material.dispose();
      build = b;
      material = m;
      level = l;
      refill = true;
    },
    refreshSurface() {
      for (const set of [initial, alternate]) {
        if (set) for (const s of set.live) s.dirty = s.cache.size !== 0;
      }
      settled = false;
    },
    triangleCount() {
      let t = 0;
      for (const child of group.children) {
        const g = (child as Mesh).geometry;
        t += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      }
      return t;
    },
    dispose() {
      group.removeFromParent();
      clearCaches();
      material.dispose();
    },
  };
}
