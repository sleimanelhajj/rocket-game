import { readFileSync } from 'node:fs';
import {
  BoxGeometry,
  MeshBasicMaterial,
  Scene,
  Matrix4,
  InstancedMesh,
  Texture,
  TextureLoader,
  type Mesh,
  type MeshStandardMaterial,
} from 'three/webgpu';
import { createCityView } from './city-view';
import { createCourseView } from './course-view';
import { roadMaterial } from './road-surface';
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
import { sampleField } from './terrain-countryside';
import {
  civilianPlots,
  fieldHedges,
  dressVillage,
  onCivilianSite,
  plotBuildings,
  plotSurfaces,
} from './civilian-plots';
import { registerVillagePlants, createCivilianScenery } from './civilian-scenery';
import { setTreeStrikes } from './tree-strikes';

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
  for (const kind of ['village', 'farm', 'wind'])
    expect(civilianPlots.filter((p) => p.kind === kind)).toHaveLength(8);
  const buildings = civilianPlots.flatMap(plotBuildings).filter((b) => b.model !== 'Rotor');
  expect(buildings).toHaveLength(336);
  expect(civilianPlots[0]).toEqual({ x: -300, z: 7900, kind: 'village', bend: 36 });
  expect(civilianPlots.some((p) => p.z < -2000)).toBe(true);
  expect(onCivilianSite(0, 10400)).toBe(false);
  for (const plot of civilianPlots) {
    for (const { x, z, model, yaw } of plotBuildings(plot)) {
      const width = model === 'GrainStore' ? 17 : model === 'Turbine' || model === 'Rotor' ? 6 : 10;
      for (const dx of [-width, width])
        for (const dz of [-8, 8]) {
          const ground = world.groundHeightAt(
            x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
            z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
          );
          expect(ground).toBeGreaterThan(world.seaLevel);
          expect(
            Math.abs(world.groundHeightAt(x, z) - ground),
            model + ' at ' + JSON.stringify(plot),
          ).toBeLessThan(5);
        }
      expect(onCivilianSite(x, z)).toBe(true);
      expect(world.groundHeightAt(x, z), JSON.stringify(plot)).toBeGreaterThan(0);
      expect(
        onCourseSite(
          world.targets!.filter((t) => t.model !== 'Command'),
          x,
          z,
        ),
        JSON.stringify(plot),
      ).toBe(false);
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
        if (
          y <= 0 ||
          onCourseSite(
            world.targets!.filter((t) => t.model !== 'Command'),
            x,
            z,
          ) ||
          !onCivilianSite(x, z)
        ) {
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
    layer.update(true, { x: 0, y: 30, z: 10400 }, 0);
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

it('loads lane colour once for course, district and village and keeps it until the last release', async () => {
  const cityKit = await new GLTFLoader().parseAsync(bytes('models/city.glb'), '');
  const models = await art();
  const courseKit = await new GLTFLoader().parseAsync(bytes('models/course-01.glb'), '');
  const scene = new Scene();
  const link = world.cities.find((city) => city.links?.length)!;
  const truck = world.targets!.find((target) => target.route)!;
  const village = { ...civilianPlots[0]!, y: 5 };
  const course = createCourseView(scene, [truck]);
  const city = createCityView(scene, [link], async () => cityKit.scene);
  const rural = createCivilianScenery(scene, world);
  const lanes: Texture[] = [];
  const deliver: (() => void)[] = [];
  vi.stubGlobal('document', {});
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url) =>
    url.endsWith('course-01.glb') ? courseKit : models,
  );
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation((url, loaded) => {
    const texture = new Texture<HTMLImageElement>();
    if (url.endsWith('lane-color.webp')) lanes.push(texture);
    deliver.push(() => loaded?.(texture));
    return texture;
  });
  try {
    course.update(true, truck, 0, null);
    city.update(true, link.objects[0]!, 0, 0);
    rural.update(true, village, 0);
    await Promise.resolve();
    city.update(true, link.objects[0]!, 0, 0);
    rural.update(true, village, 0);
    expect(lanes.length).toBe(1);
    const material = (mesh: Mesh) => mesh.material as MeshStandardMaterial;
    const highway = material(scene.getObjectByName('Intercity road') as Mesh);
    const approach = material(scene.getObjectByName('course-road-' + truck.id) as Mesh);
    const lane = material(scene.getObjectByName('Civilian scenery')!.children[0]!.children[1] as Mesh);
    expect(highway.map).toBe(lanes[0]);
    expect(approach.map).toBe(highway.map);
    expect(approach).not.toBe(highway);
    expect(lane.map).toBeNull();
    const release = vi.spyOn(lanes[0]!, 'dispose');
    const closed = roadMaterial(scene, 'lane');
    closed.dispose();
    course.dispose();
    expect(release).not.toHaveBeenCalled();
    for (const finish of deliver) finish();
    expect(closed.map).toBeNull();
    expect(lane.map).toBe(highway.map);
    expect(lane.normalMap).toBeTruthy();
    expect(lane.roughnessMap).toBeTruthy();
    const late = roadMaterial(scene, 'lane');
    expect(late.map).toBe(highway.map);
    late.dispose();
    const separate = roadMaterial(new Scene(), 'asphalt');
    expect(separate.map).not.toBe(highway.map);
    separate.dispose();
    city.dispose();
    expect(release).not.toHaveBeenCalled();
    rural.dispose();
    expect(release).toHaveBeenCalledOnce();
    const reopened = roadMaterial(scene, 'asphalt');
    expect(reopened.map).not.toBe(highway.map);
    reopened.dispose();
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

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
    expect(scene.getObjectByName('Civilian scenery')!.children).toHaveLength(1);
    const rotor = scene.getObjectByName('Rotor') as InstancedMesh;
    scene.traverse((node) => {
      if (node instanceof InstancedMesh) expect(node.userData.impactKind, node.name).toBeTruthy();
    });
    expect(rotor.isInstancedMesh).toBe(true);
    expect(rotor.count).toBeGreaterThan(1);
    const first = new Matrix4(),
      next = new Matrix4();
    rotor.getMatrixAt(0, first);
    layer.update(true, here, 2);
    expect(scene.getObjectByName('Civilian scenery')!.children).toHaveLength(2);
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

it('uses a stable, varied kit with a single padded material atlas for the whole village', async () => {
  const site = civilianPlots[0]!;
  const buildings = plotBuildings(site);
  const dressing = dressVillage(site, world);
  expect(dressVillage(site, world)).toEqual(dressing);
  const parts = new Set([...buildings, ...dressing.props].map((b) => b.model));
  expect(parts.size).toBeGreaterThan(10);
  for (const name of [
    'ClockTower',
    'Cottage',
    'Farmhouse',
    'Shop',
    'Barn',
    'Shed',
    'GardenWall',
    'SplitRail',
    'Bridge',
    'Utility',
    'Lamp',
  ]) {
    expect(parts.has(name), name).toBe(true);
  }
  const { scene } = await art();
  let bad = 0;
  for (const item of scene.children) {
    const geometry = (item as Mesh).geometry;
    const uv = geometry.getAttribute('uv');
    expect(uv.count).toBe(geometry.getAttribute('position').count);
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * 3,
        v = uv.getY(i) * 3;
      if (
        !Number.isFinite(u + v) ||
        u < 0 ||
        v < 0 ||
        u > 3 ||
        v > 3 ||
        Math.min(Math.abs(u - Math.round(u)), Math.abs(v - Math.round(v))) < 0.045
      )
        bad++;
    }
  }
  expect(bad).toBe(0);
});

it('follows the agricultural parcel seams while keeping trees off roads and house sites', () => {
  const site = civilianPlots.find((p) => p.kind === 'farm')!;
  const plants = fieldHedges(site, world);
  expect(plants.length).toBeGreaterThan(20);
  expect(fieldHedges(site, world)).toEqual(plants);
  for (const { x, z } of plants) {
    expect(sampleField(x, z).edgeM).toBeLessThanOrEqual(2.3);
    expect(onCivilianSite(x, z)).toBe(false);
    expect(onCourseSite(world.targets!, x, z)).toBe(false);
  }
});

it('replants fallen village trees at the same world root when the detail model changes', async () => {
  const site = civilianPlots.find((p) => p.kind === 'farm')!;
  const tree = dressVillage(site, world).plants.find((p) => p.model.startsWith('Garden_'))!;
  const { x, z, model } = tree;
  const scene = new Scene();
  const geometry = new BoxGeometry(3, 8, 3);
  const material = new MeshBasicMaterial();
  const parts = [{ geometry, material }];
  registerVillagePlants(
    scene,
    async () =>
      new Map([
        [model, parts],
        ['Tree_Broadleaf_' + model.slice(-1) + '_Far', parts],
      ]),
  );
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(await art());
  const layer = createCivilianScenery(scene, world);
  const focus = { x: site.x, y: world.groundHeightAt(site.x, site.z), z: site.z };
  const read = () => {
    const mesh = scene.getObjectByName('Garden ' + model) as InstancedMesh;
    const pose = new Matrix4();
    mesh.getMatrixAt(0, pose);
    return { pose, mesh };
  };
  try {
    setTreeStrikes(scene, [{ x, y: world.groundHeightAt(x, z), z, radius: 3, power: 1 }]);
    layer.update(true, focus, 0);
    await Promise.resolve();
    layer.update(true, focus, 1);
    await Promise.resolve();
    const near = read();
    expect(near.pose.elements[5]).toBeCloseTo(0);
    layer.update(true, { ...focus, x: site.x + 400 }, 2);
    await Promise.resolve();
    const far = read();
    expect(far.mesh).not.toBe(near.mesh);
    expect(far.pose).toEqual(near.pose);
    setTreeStrikes(scene, []);
    expect(read().pose.elements[5]).toBeGreaterThan(0);
  } finally {
    layer.dispose();
    material.dispose();
    geometry.dispose();
    load.mockRestore();
  }
});

it('retains every bush at the same transform across the hedge transition', async () => {
  const gltf = await art();
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const geometry = new BoxGeometry(2, 1.6, 2);
  geometry.setAttribute('color', geometry.getAttribute('normal').clone());
  geometry.computeBoundingBox();
  const material = new MeshBasicMaterial({ alphaTest: 0.32 });
  const library = new Map([['Bush_A', [{ geometry, material }]]]);
  registerVillagePlants(scene, async () => library);
  const layer = createCivilianScenery(scene, world);
  const site = civilianPlots[0]!;
  const focus = { x: site.x, y: world.groundHeightAt(site.x, site.z), z: site.z };
  try {
    layer.update(true, focus, 0);
    await Promise.resolve();
    layer.update(true, focus, 1);
    await Promise.resolve();
    const full = scene.getObjectByName('Garden Bush_A') as InstancedMesh;
    const proxy = scene.getObjectByName('Hedge Bush_A') as InstancedMesh;
    const total = full.count;
    expect(total).toBeGreaterThan(0);
    expect(proxy.visible).toBe(false);
    expect(proxy.geometry.getIndex()!.count).toBe(24 * 3);
    const a = new Matrix4(),
      b = new Matrix4();
    for (let i = 0; i < total; i++) {
      full.getMatrixAt(i, a);
      proxy.getMatrixAt(total - 1 - i, b);
      if (!a.equals(b)) throw new Error('Hedge moved during LOD');
    }
    for (const fraction of [0, 0.25, 0.5, 0.75, 1, 0]) {
      layer.update(true, { ...focus, x: focus.x + 460 + 180 * fraction }, 2);
      expect(proxy.count).toBe(Math.round(fraction * total));
      expect(full.count + proxy.count).toBe(total);
      expect(full.visible).toBe(fraction < 1);
      expect(proxy.visible).toBe(fraction > 0);
    }
  } finally {
    layer.dispose();
    material.dispose();
    geometry.dispose();
    load.mockRestore();
  }
});

it('keeps the opening clock tower visible above the terrain from the pad', () => {
  const tower = plotBuildings(civilianPlots[0]!).find((b) => b.model === 'ClockTower')!;
  const pad = world.launchPad;
  const top = world.groundHeightAt(tower.x, tower.z) + 39;

  for (let i = 1; i < 100; i++) {
    const t = i / 100;
    const ground = world.groundHeightAt(tower.x * t, pad.z + t * (tower.z - pad.z));
    expect(ground).toBeLessThan(pad.heightM + t * (top - pad.heightM));
  }
});
