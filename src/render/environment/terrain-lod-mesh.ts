/** Chunked terrain meshes. Spec: docs/specs/terrain-lod.md §2. */
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu';
import { TERRAIN_LOD_CONFIG, type TerrainLodConfig, type TerrainLodLevel } from '@/config/terrain-lod';
import type { Heightfield } from '@/sim/world/heightfield';
import { buildTerrainChunks, chooseLodStride, distanceToChunk, type TerrainChunk } from './terrain-lod';
import type { TerrainRegion } from './terrain-smooth-geometry';
import { buildOverview } from './terrain-overview';
import type { FocusPoint } from './types';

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
  setField(field: Heightfield): void;
  update(focus: FocusPoint, clipRadiusM: number): void;
  /** Texture/detail change invalidates both caches and disposes the old material. */
  setLook(build: ChunkGeometryBuilder, material: Material, level: TerrainLodLevel): void;
  refreshSurface(): void;
  triangleCount(): number;
  dispose(): void;
}

interface ChunkState {
  readonly chunk: TerrainChunk;
  mesh: Mesh | null;
  stride: number;
  dirty: boolean;
  /** At most current and previous geometries. */
  readonly cache: Map<number, BufferGeometry>;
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
): TerrainLod {
  const group = new Group();
  group.name = 'terrain';
  let overview: ReturnType<typeof buildOverview> | undefined;
  function closeOverview() {
    overview?.dispose();
    overview = undefined;
  }
  const prepare = (field: Heightfield) => {
    // The course grid spans 20x as many metres. Split its 10 km blocks into 2 km tiles.
    const layout = progressive && field !== hf ? { ...cfg, chunkCells: 10, strides: [1, 2, 5, 10] } : cfg;
    const bounds = buildTerrainChunks(field, layout, seaLevelM);
    const maxHeightM = bounds.reduce((y, chunk) => Math.max(y, chunk.maxY), seaLevelM);
    const chunks = bounds.map((chunk): ChunkState => ({
      chunk,
      mesh: null,
      stride: 0,
      dirty: false,
      cache: new Map(),
    }));
    return { field, chunks, maxHeightM, layout };
  };
  const play = prepare(hf);
  let course: typeof play | undefined;
  let active = play;
  let refill = true;
  let settled = false;
  const previous = { x: 0, y: 0, z: 0, radius: 0 };
  const pending: { s: ChunkState; stride: number; d: number }[] = [];

  function setStride(s: ChunkState, stride: number) {
    if (s.dirty) {
      for (const old of s.cache.values()) old.dispose();
      s.cache.clear();
      s.dirty = false;
    }
    let geometry = s.cache.get(stride);
    if (!geometry) {
      const c = s.chunk;
      geometry = build({ i0: c.i0, j0: c.j0, cells: c.cells }, stride, c.skirtM, active.field);
      s.cache.set(stride, geometry);
    }
    if (!s.mesh) {
      s.mesh = new Mesh(geometry, material);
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
    const streaming = active !== play;
    for (const s of active.chunks) {
      const d = distanceToChunk(s.chunk, x, y, z);
      if (streaming && d > radius + cfg.preloadM) {
        if (s.mesh && d > radius + cfg.evictionM) release(s);
        continue;
      }
      const near = cfg.distanceNearM * (s.stride === 1 ? 1 + cfg.hysteresis : 1);
      const stride =
        streaming && d <= near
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
    pending.sort((a, b) => a.d - b.d);
    let builds = 0;
    settled = true;
    for (const { s, stride, d } of pending) {
      if (s.dirty || !s.cache.has(stride)) {
        // Guarantee native contact geometry immediately, even on teleport/retry.
        const immediate = progressive ? d <= (streaming ? cfg.distanceNearM : 500) : refill;
        if (!immediate && builds >= cfg.maxRebuildsPerFrame) {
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
    else overview?.reveal(active.chunks);
    pending.length = 0;
    refill = false;
  }

  function clearCaches() {
    closeOverview();
    play.chunks.forEach(release);
    course?.chunks.forEach(release);
  }

  update(initialFocus, Infinity);
  return {
    group,
    get maxHeightM() {
      return active.maxHeightM;
    },
    update,
    setField(next) {
      if (next === active.field) return;
      closeOverview();
      group.clear();
      if (next === play.field) active = play;
      else {
        if (course?.field !== next) {
          course?.chunks.forEach(release);
          course = prepare(next);
        }
        active = course;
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
      for (const set of [play, course]) {
        if (set) for (const s of set.chunks) s.dirty = s.cache.size !== 0;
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
