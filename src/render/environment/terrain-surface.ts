import type { BufferGeometry } from 'three/webgpu';
import type { TerrainMaterialConfig } from '@/config/terrain-material';
import { heightAtVertex, type Heightfield } from '@/sim/world/heightfield';
import { terrainLayerWeights, vertexJitter } from './terrain-layers';
import { gradientNormal, perimeterLoop, type TerrainRegion } from './terrain-smooth-geometry';

// Only deposition arrives after contact. Keep its shared source out of the
// serializable geometry data, with the same lifetime as the cached tile.
interface DepositSource {
  deposit: Float32Array;
  seaLevelM: number;
  layers: TerrainMaterialConfig;
}
export const depositSource = new WeakMap<BufferGeometry, DepositSource>();

/** Preserve the tile and GPU buffers. Unknown builders still need a rebuild. */
export function refreshDeposit(g: BufferGeometry, region: TerrainRegion, stride: number, field: Heightfield) {
  const source = depositSource.get(g);
  if (!source) return false;
  const drainage = g.getAttribute('drainage');
  const splat = g.getAttribute('splat');
  let k = 0,
    changed = false;
  for (let j = region.j0; j <= region.j0 + region.cells; j += stride) {
    const row = j * field.verticesPerSide;
    for (let i = region.i0; i <= region.i0 + region.cells; i += stride, k++) {
      const deposit = source.deposit[row + i]!;
      if (drainage.getY(k) === deposit) continue;
      // Recompute the original double-precision normal before rounding the new weights.
      const normalY = gradientNormal(field, i, j, 1)[1];
      const weights = terrainLayerWeights(
        heightAtVertex(field, i, j) - source.seaLevelM,
        normalY,
        vertexJitter(i, j),
        source.layers,
        { flow: drainage.getX(k), deposit },
      );
      drainage.setY(k, deposit);
      splat.setXYZW(k, ...weights);
      changed = true;
    }
  }
  if (changed) {
    if (drainage.count > k) {
      for (const top of perimeterLoop(region.cells / stride + 1)) {
        drainage.setY(k, drainage.getY(top));
        splat.setXYZW(k, splat.getX(top), splat.getY(top), splat.getZ(top), splat.getW(top));
        k++;
      }
    }
    drainage.needsUpdate = true;
    splat.needsUpdate = true;
  }
  return true;
}
