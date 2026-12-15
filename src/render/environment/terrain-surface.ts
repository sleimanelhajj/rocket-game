import type { BufferGeometry } from 'three/webgpu';
import type { Heightfield } from '@/sim/world/heightfield';
import type { TerrainRegion } from './terrain-smooth-geometry';

// Only deposition arrives after contact. Keep its shared source out of the
// serializable geometry data, with the same lifetime as the cached tile.
export const depositSource = new WeakMap<BufferGeometry, Float32Array>();

export function surfaceChanged(g: BufferGeometry, region: TerrainRegion, stride: number, field: Heightfield) {
  const current = depositSource.get(g);
  if (!current) return true;
  const drainage = g.getAttribute('drainage');
  let k = 0;
  for (let j = 0; j <= region.cells; j += stride) {
    const row = (region.j0 + j) * field.verticesPerSide + region.i0;
    for (let i = 0; i <= region.cells; i += stride) {
      if (drainage.getY(k++) !== current[row + i]) return true;
    }
  }
  return false;
}
