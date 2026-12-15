import { Mesh, MeshBasicMaterial } from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { TERRAIN_LOD_CONFIG as cfg } from '@/config/terrain-lod';
import { createTerrainLod } from './terrain-lod-mesh';
import { createTerrainGeometry } from './terrain-mesh';
import { createSmoothTerrainGeometry } from './terrain-material';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import type { TerrainRegion } from './terrain-smooth-geometry';
import type { Heightfield } from '@/sim/world/heightfield';

it.each([false, true])(
  'fills from the pad out with one gap-free temporary overview (indexed %s)',
  (indexed) => {
    const hf: Heightfield = {
      cellsPerSide: 500,
      verticesPerSide: 501,
      heights: new Float32Array(501 ** 2),
      halfExtentM: 2500,
      cellSizeM: 10,
    };
    const build = (r: TerrainRegion, s: number, skirt: number, f: Heightfield) =>
      indexed
        ? createSmoothTerrainGeometry(f, s, 0, TERRAIN_MATERIAL_CONFIG, r, skirt)
        : createTerrainGeometry(f, ENVIRONMENT_CONFIG, s, r, skirt);
    const focus = { x: 0, y: 1, z: 0 };
    const lod = createTerrainLod(hf, 0, build, new MeshBasicMaterial(), cfg.levels.high, focus, cfg, true);
    const count = () => lod.group.children.length;
    expect(count()).toBeLessThan(20);
    const overview = lod.group.getObjectByName('terrain-overview') as Mesh;
    expect(overview.geometry.drawRange.count).toBe((101 - count()) * 5 * 5 * 6);
    const old = count();
    lod.update(focus, 8000);
    expect(count() - old).toBe(cfg.maxRebuildsPerFrame);
    expect(overview.geometry.drawRange.count).toBe((101 - count()) * 5 * 5 * 6);
    for (let i = 0; i < 30; i++) lod.update(focus, 8000);
    expect(count()).toBe(100);
    expect(overview.parent).toBeNull();
    lod.setField({ ...hf, cellSizeM: 200, halfExtentM: 50000 });
    lod.update(focus, 8000);
    expect(count()).toBeLessThan(20);
    lod.setField(hf);
    lod.update(focus, 8000);
    expect(count()).toBe(100);
    lod.dispose();
  },
);
