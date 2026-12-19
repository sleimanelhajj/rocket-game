import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three/webgpu';
import type { EnvironmentConfig } from '@/config/environment';
import type { Heightfield } from '@/sim/world/heightfield';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { hexToLinearRgb, TERRAIN_PALETTE } from '../materials/palette';
import { buildSmoothTerrainGeometryData, type TerrainRegion } from './terrain-smooth-geometry';

const layers = [TERRAIN_PALETTE.sand, TERRAIN_PALETTE.grass, TERRAIN_PALETTE.rock, TERRAIN_PALETTE.snow].map(
  hexToLinearRgb,
);

/** Wraps the pure terrain data in a BufferGeometry. Caller owns geometry disposal. */
export function createTerrainGeometry(
  hf: Heightfield,
  cfg: EnvironmentConfig,
  stride: number,
  region?: TerrainRegion,
  skirtM?: number,
): BufferGeometry {
  const data = buildSmoothTerrainGeometryData(hf, {
    ...(region ? { region } : {}),
    ...(skirtM ? { skirtM } : {}),
    stride,
    seaLevelM: cfg.seaLevelM,
    layers: TERRAIN_MATERIAL_CONFIG,
  });
  // Blend once per shared vertex. Low uploads no layer or drainage attributes.
  const colors = new Float32Array(data.vertexCount * 3);
  for (let i = 0; i < data.vertexCount; i++) {
    for (let layer = 0; layer < layers.length; layer++) {
      const weight = data.splat[4 * i + layer]!;
      if (!weight) continue;
      const rgb = layers[layer]!;
      for (let c = 0; c < 3; c++) colors[3 * i + c] = colors[3 * i + c]! + weight * rgb[c]!;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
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
