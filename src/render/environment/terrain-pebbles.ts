/** Riverbed stones from the shared Blender rock. Spec: terrain-material.md §2.12. */
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three/webgpu';
import { SURFACE_DETAIL, TERRAIN_MATERIAL_CONFIG as terrain } from '@/config/terrain-material';
import type { GraphicsQualitySettings } from '@/config/graphics';
import type { IslandWorld } from '@/sim/world/island-world';
import { onCourseSite } from '@/sim/world/target-course';
import { onCivilianSite } from './civilian-plots';
import { triangleSample } from '@/sim/world/heightfield';
import { hash01, surfaceNormalY } from './scatter-placement';
import type { FocusPoint } from './types';
import type { VegetationModels } from './vegetation-models';

type Site = Pick<IslandWorld, 'launchPad' | 'heightfield' | 'seaLevel' | 'masks'>;
interface Pebble extends FocusPoint {
  yaw: number;
  scale: number;
}
const cfg = SURFACE_DETAIL.pebbles;

export function pebblePlacements(site: Site, focus: FocusPoint, radiusM: number): Pebble[] {
  const { masks, launchPad: pad, seaLevel, heightfield: hf } = site;
  const result: Pebble[] = [];
  if (!masks || radiusM <= 0) return result;
  const { cellSizeM: cell, halfExtentM: half, verticesPerSide: n } = hf;
  const index = (a: number) => Math.floor((a + half) / cell);
  for (let j = Math.max(0, index(focus.z - radiusM)); j <= Math.min(n - 2, index(focus.z + radiusM)); j++) {
    for (let i = Math.max(0, index(focus.x - radiusM)); i <= Math.min(n - 2, index(focus.x + radiusM)); i++) {
      const k = j * n + i;
      for (let s = 0; s < cfg.perCell * 4; s += 4) {
        const u = hash01(i, j, s);
        const v = hash01(i, j, s + 1);
        if (triangleSample(masks.flow, k, n, u, v) < terrain.erosion.riverbedFlowMin) continue;
        const x = (i + u) * cell - half;
        const z = (j + v) * cell - half;
        if (
          Math.hypot(x - focus.x, z - focus.z) > radiusM ||
          Math.hypot(x - pad.x, z - pad.z) < pad.flatRadiusM
        )
          continue;
        const y = triangleSample(hf.heights, k, n, u, v);
        if (
          y <= seaLevel ||
          y - seaLevel >= terrain.snowStartM ||
          1 - surfaceNormalY(hf, x, z) > terrain.erosion.gullySlopeMin
        )
          continue;
        const scale = cfg.minScale + (cfg.maxScale - cfg.minScale) * hash01(i, j, s + 2);
        result.push({ x, y, z, scale, yaw: hash01(i, j, s + 3) * Math.PI * 2 });
        if (result.length === cfg.maxCount) return result;
      }
    }
  }
  return result;
}

export function createPebbleLayer(world: IslandWorld) {
  const group = new Group();
  group.name = 'riverbed-stones';
  const meshes: InstancedMesh[] = [];
  const transform = new Matrix4();
  const scale = new Vector3();
  let last: FocusPoint | null = null;
  let radiusM = 0;
  function update(focus: FocusPoint, graphics: GraphicsQualitySettings, models: VegetationModels | null) {
    const mode = terrain.detailNormals[graphics.terrainDetail];
    const radius = cfg.radiusM[mode];
    if (
      !radius ||
      !world.masks ||
      !models ||
      graphics.vegetation === 'off' ||
      focus.y > world.seaLevel + terrain.snowStartM + cfg.maxHeightM ||
      focus.y - world.groundHeightAt(focus.x, focus.z) > cfg.maxHeightM
    ) {
      group.visible = false;
      return;
    }
    group.visible = true;
    if (last && radius === radiusM && Math.hypot(focus.x - last.x, focus.z - last.z) < cfg.refreshM) return;
    last = { ...focus };
    radiusM = radius;
    if (!meshes.length) {
      for (const part of models.get('Rock_A') ?? []) {
        const mesh = new InstancedMesh(part.geometry, part.material, cfg.maxCount);
        mesh.receiveShadow = true;
        mesh.userData.impactKind = 'rock';
        group.add(mesh);
        meshes.push(mesh);
      }
    }
    const candidates = pebblePlacements(world, focus, radiusM);
    const sites = world.targets;
    const stones = sites?.length
      ? candidates.filter(
          (p) =>
            !onCourseSite(sites, p.x, p.z) && !onCivilianSite(p.x, p.z) && !world.roadClearance?.(p.x, p.z),
        )
      : candidates;
    for (const mesh of meshes) {
      mesh.count = stones.length;
      stones.forEach((p, i) => {
        transform.makeRotationY(p.yaw).scale(scale.setScalar(p.scale)).setPosition(p.x, p.y, p.z);
        mesh.setMatrixAt(i, transform);
      });
      mesh.visible = stones.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  return {
    group,
    setWorld(next: IslandWorld) {
      world = next;
      last = null;
      group.visible = false;
    },
    update,
    dispose() {
      for (const m of meshes) m.dispose();
      group.clear();
    },
  };
}
