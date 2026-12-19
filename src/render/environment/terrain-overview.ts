import { BufferAttribute, Mesh, type Group, type Material } from 'three/webgpu';
import type { Heightfield } from '@/sim/world/heightfield';
import type { ChunkGeometryBuilder } from './terrain-lod-mesh';
import type { TerrainChunk } from './terrain-lod';
import type { FocusPoint } from './types';

/**
 * One low-density horizon draw while the individual terrain tiles stream in.
 * Both ground builders emit six vertices/indices per cell, in row-major order.
 * Retire covered cells as a unit. No overlapping surfaces, height morph or holes.
 */
export function buildOverview(
  field: Heightfield,
  focus: FocusPoint,
  chunkCells: number,
  material: Material,
  build: ChunkGeometryBuilder,
  group: Group,
) {
  // Keep the previous overview sample spacing and 100 × 100 cell budget
  // when four small terrain draws become a single larger tile.
  const samples = chunkCells === 20 ? 10 : 5;
  const stride = chunkCells / samples;
  const cells = Math.min(field.cellsPerSide, 100 * stride);
  const first = (v: number) =>
    Math.max(
      0,
      Math.min(
        field.cellsPerSide - cells,
        Math.floor((v + field.halfExtentM) / field.cellSizeM / chunkCells) * chunkCells - cells / 2,
      ),
    );
  const i0 = first(focus.x),
    j0 = first(focus.z);
  const geometry = build({ i0, j0, cells }, stride, 0, field);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'terrain-overview';
  mesh.receiveShadow = true;
  group.add(mesh);
  const side = cells / stride;
  const source = geometry.index?.array;
  // At most 100 × 100 cells, including the non-indexed fallback's 60k vertices.
  const indices = new BufferAttribute(new Uint16Array(6 * side * side), 1);
  geometry.setIndex(indices);
  const width = cells / chunkCells;
  const covered = new Uint8Array(width * width);
  return {
    reveal(chunks: Iterable<{ chunk: TerrainChunk; mesh: Mesh | null }>) {
      covered.fill(0);
      for (const { chunk, mesh: tile } of chunks) {
        if (!tile?.parent) continue;
        const x = (chunk.i0 - i0) / chunkCells;
        const z = (chunk.j0 - j0) / chunkCells;
        if (x >= 0 && z >= 0 && x < width && z < width) covered[z * width + x] = 1;
      }
      let n = 0;
      for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
          if (covered[Math.floor(z / samples) * width + Math.floor(x / samples)]) continue;
          const start = (z * side + x) * 6;
          for (let k = start; k < start + 6; k++) indices.array[n++] = source?.[k] ?? k;
        }
      }
      mesh.visible = n > 0;
      indices.clearUpdateRanges();
      if (n) {
        indices.addUpdateRange(0, n);
        indices.needsUpdate = true;
      }
      geometry.setDrawRange(0, n);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
    },
  };
}
