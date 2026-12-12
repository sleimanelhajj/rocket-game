import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three/webgpu';
import type { EnvironmentConfig } from '@/config/environment';
import type { Heightfield } from '@/sim/world/heightfield';
import { TERRAIN_PALETTE } from '../materials/palette';
import { buildTerrainGeometryData } from './terrain-geometry';
import type { TerrainRegion } from './terrain-smooth-geometry';

/** Wraps the pure terrain data in a BufferGeometry. Caller owns geometry disposal. */
export function createTerrainGeometry(
  hf: Heightfield,
  cfg: EnvironmentConfig,
  stride: number,
  region?: TerrainRegion,
  skirtM?: number,
): BufferGeometry {
  const data = buildTerrainGeometryData(hf, {
    ...(region ? { region } : {}),
    ...(skirtM ? { skirtM } : {}),
    stride,
    seaLevelM: cfg.seaLevelM,
    style: cfg.style,
    palette: TERRAIN_PALETTE,
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
  geometry.setAttribute('color', new BufferAttribute(data.colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createTerrainMesh(geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}
