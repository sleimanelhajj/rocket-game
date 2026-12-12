/**
 * Chunked terrain meshes: one Mesh per land chunk, stride chosen per frame from the focus distance.
 * Spec: docs/specs/terrain-lod.md §2.
 */
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu';
import { TERRAIN_LOD_CONFIG, type TerrainLodConfig, type TerrainLodLevel } from '@/config/terrain-lod';
import type { Heightfield } from '@/sim/world/heightfield';
import { buildTerrainChunks, chooseLodStride, distanceToChunk, type TerrainChunk } from './terrain-lod';
import type { TerrainRegion } from './terrain-smooth-geometry';
import type { FocusPoint } from './types';

/** Builds one chunk's geometry (textured or vertex-colour builder). */
export type ChunkGeometryBuilder = (region: TerrainRegion, stride: number, skirtM: number) => BufferGeometry;

export interface TerrainLod {
  readonly group: Group;
  update(focus: FocusPoint): void;
  /** New builder/material/level (terrain option changed): rebuilds every chunk now. Old material is disposed. */
  setLook(build: ChunkGeometryBuilder, material: Material, level: TerrainLodLevel): void;
  /** Triangles currently held by chunk meshes (before frustum culling). */
  triangleCount(): number;
  dispose(): void;
}

interface ChunkState {
  readonly chunk: TerrainChunk;
  readonly mesh: Mesh;
  stride: number;
  /** stride → geometry; at most current + previous. */
  readonly cache: Map<number, BufferGeometry>;
}

export function createTerrainLod(
  hf: Heightfield,
  seaLevelM: number,
  build: ChunkGeometryBuilder,
  material: Material,
  level: TerrainLodLevel,
  initialFocus: FocusPoint,
  cfg: TerrainLodConfig = TERRAIN_LOD_CONFIG,
): TerrainLod {
  const group = new Group();
  group.name = 'terrain';
  let builder = build;
  let mat = material;
  let lvl = level;
  let focus = initialFocus;
  const chunks: ChunkState[] = buildTerrainChunks(hf, cfg, seaLevelM).map((chunk) => {
    const mesh = new Mesh(undefined, mat);
    mesh.name = 'terrain-chunk';
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return { chunk, mesh, stride: 0, cache: new Map() };
  });

  const geometryFor = (s: ChunkState, stride: number): BufferGeometry => {
    let g = s.cache.get(stride);
    if (!g) {
      const c = s.chunk;
      g = builder({ i0: c.i0, j0: c.j0, cells: c.cells }, stride, c.skirtM);
      s.cache.set(stride, g);
    }
    return g;
  };
  const setStride = (s: ChunkState, stride: number): void => {
    const prev = s.stride;
    s.mesh.geometry = geometryFor(s, stride);
    s.stride = stride;
    for (const [k, g] of s.cache) {
      if (k !== stride && k !== prev) {
        g.dispose();
        s.cache.delete(k);
      }
    }
    if (!s.mesh.parent) group.add(s.mesh);
  };
  const clearCaches = (): void => {
    for (const s of chunks) {
      for (const g of s.cache.values()) g.dispose();
      s.cache.clear();
      s.stride = 0;
    }
  };
  const refresh = (all: boolean): void => {
    const pending: { s: ChunkState; stride: number; d: number }[] = [];
    const scaleXZ = group.scale.x;
    const cellSizeM = hf.cellSizeM * scaleXZ;
    for (const s of chunks) {
      const d = distanceToChunk(s.chunk, focus.x, focus.y, focus.z, scaleXZ);
      const current = s.stride || undefined;
      const stride = chooseLodStride(d, cellSizeM, cfg.strides, lvl, current, cfg.hysteresis);
      if (stride !== s.stride) pending.push({ s, stride, d });
    }
    pending.sort((a, b) => a.d - b.d);
    let builds = 0;
    for (const p of pending) {
      const cached = p.s.cache.has(p.stride);
      if (!all && !cached && builds >= cfg.maxRebuildsPerFrame) continue;
      if (!cached) builds++;
      setStride(p.s, p.stride);
    }
  };

  refresh(true);

  return {
    group,
    update(f) {
      focus = f;
      refresh(false);
    },
    setLook(b, m, l) {
      const old = mat;
      builder = b;
      mat = m;
      lvl = l;
      clearCaches();
      for (const s of chunks) s.mesh.material = m;
      refresh(true);
      if (old !== m) old.dispose();
    },
    triangleCount() {
      let t = 0;
      for (const s of chunks) {
        const g = s.mesh.geometry;
        t += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      }
      return t;
    },
    dispose() {
      group.removeFromParent();
      clearCaches();
      mat.dispose();
    },
  };
}
