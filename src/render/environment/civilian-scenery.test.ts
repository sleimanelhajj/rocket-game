import { readFileSync } from 'node:fs';
import { Scene, Matrix4, type InstancedMesh, type Mesh } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { vi } from 'vitest';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from '@/sim/world';
import { onCourseSite } from '@/sim/world/target-course';
import { civilianPlots, onCivilianSite, plotBuildings, plotSurfaces } from './civilian-plots';
import { createCivilianScenery } from './civilian-scenery';

const bytes = (file: string) => new Uint8Array(readFileSync('public/assets/' + file)).buffer;
const meta = JSON.parse(readFileSync('public/assets/terrain/island-01.json', 'utf8')) as HeightmapMeta;
const world = createDistanceWorld(
  createWorldFromHeightmap(
    meta,
    parseHeightmapAsset(meta, bytes('terrain/island-01.u16')),
    parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes('terrain/' + meta.masks!.file)),
  ),
);

it('keeps the plots dry, clear of existing routes, reserved for buildings and distributed from start to finish', () => {
  expect(civilianPlots.some((p) => p.z > 51000)).toBe(true);
  expect(civilianPlots.some((p) => p.z < -6000)).toBe(true);
  expect(onCivilianSite(0, 52000)).toBe(false);
  for (const plot of civilianPlots) {
    for (const { x, z, model, yaw } of plotBuildings(plot)) {
      const width = model === 'GrainStore' ? 17 : model === 'Turbine' || model === 'Rotor' ? 6 : 10;
      for (const dx of [-width, width])
        for (const dz of [-8, 8]) {
          const ground = world.groundHeightAt(
            x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
            z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
          );
          expect(
            Math.abs(world.groundHeightAt(x, z) - ground),
            model + ' at ' + JSON.stringify(plot),
          ).toBeLessThan(5);
        }
      expect(onCivilianSite(x, z)).toBe(true);
      expect(world.groundHeightAt(x, z), JSON.stringify(plot)).toBeGreaterThan(0);
      expect(onCourseSite(world.targets!, x, z), JSON.stringify(plot)).toBe(false);
    }
    const surfaces = plotSurfaces(plot, world);
    expect(surfaces.length).toBeGreaterThan(2);
    const asphalt = surfaces[0]!.getAttribute('position');
    expect(Math.hypot(asphalt.getX(2) - asphalt.getX(0), asphalt.getZ(2) - asphalt.getZ(0))).toBeLessThan(10);
    let error = 0;
    for (const surface of surfaces) {
      const pos = surface.getAttribute('position');
      const index = surface.getIndex()!;
      for (let i = 0; i < index.count; i += 3) {
        let x = 0,
          y = 0,
          z = 0;
        for (let j = i; j < i + 3; j++) {
          const k = index.getX(j);
          x += pos.getX(k) / 3;
          y += pos.getY(k) / 3;
          z += pos.getZ(k) / 3;
        }
        x += plot.x;
        z += plot.z;
        error = Math.max(error, Math.abs(y - world.groundHeightAt(x, z)));
        if (y <= 0 || onCourseSite(world.targets!, x, z) || !onCivilianSite(x, z)) {
          throw new Error('Bad surface at ' + [x, y, z] + ' in ' + JSON.stringify(plot));
        }
      }
      surface.dispose();
    }
    expect(error).toBeLessThan(0.002);
  }
});

it('uses separate access lane layouts for each type of settlement', () => {
  const layouts = new Set(
    ['wind', 'farm', 'village'].map((kind) => {
      const plot = civilianPlots.find((p) => p.kind === kind)!;
      return plotBuildings(plot)
        .filter((p) => !p.model.endsWith('House'))
        .map((p) => p.z - plot.z)
        .join(',');
    }),
  );
  expect(layouts.size).toBe(3);
});

it('releases the optional model if the environment closes during loading', async () => {
  const gltf = await art();
  const dispose = vi.spyOn((gltf.scene.getObjectByName('Turbine') as Mesh).geometry, 'dispose');
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const layer = createCivilianScenery(scene, world);
  try {
    layer.update(true, { x: 0, y: 30, z: 52000 }, 0);
    layer.dispose();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
  } finally {
    load.mockRestore();
  }
});

async function art() {
  return new GLTFLoader().parseAsync(bytes('models/civilian-01.glb'), '');
}

it('leaves the procedural fallback and Play free of authored plots', () => {
  const scene = new Scene();
  const layer = createCivilianScenery(scene, { ...world, source: 'procedural', targets: [] });
  layer.update(true, { x: 0, y: 20, z: 0 }, 0);
  expect(scene.children).toHaveLength(0);
  layer.dispose();
});

it('loads original art only near active settlements, animates rotors and releases shared resources', async () => {
  const gltf = await art();
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const layer = createCivilianScenery(scene, world);
  try {
    for (const plot of civilianPlots)
      for (const item of plotBuildings(plot)) {
        const part = gltf.scene.getObjectByName(item.model) as Mesh;
        expect(part.geometry.hasAttribute('color')).toBe(true);
      }
    const here = { ...civilianPlots.find((p) => p.kind === 'wind')!, y: 100 };
    layer.update(false, here, 0);
    layer.update(true, { ...here, y: 15000 }, 0);
    expect(load).not.toHaveBeenCalled();
    layer.update(true, here, 0);
    await Promise.resolve();
    layer.update(true, here, 1);
    const rotor = scene.getObjectByName('Rotor') as InstancedMesh;
    expect(rotor.isInstancedMesh).toBe(true);
    expect(rotor.count).toBeGreaterThan(1);
    const first = new Matrix4(),
      next = new Matrix4();
    rotor.getMatrixAt(0, first);
    layer.update(true, here, 2);
    rotor.getMatrixAt(0, next);
    expect(first.equals(next)).toBe(false);
    expect(first.elements.slice(12)).toEqual(next.elements.slice(12));
    expect(load).toHaveBeenCalledTimes(1);
    const dispose = vi.spyOn(rotor.geometry, 'dispose');
    layer.update(false, here, 2);
    expect(scene.children[0]!.visible).toBe(false);
    layer.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
  } finally {
    load.mockRestore();
  }
});
