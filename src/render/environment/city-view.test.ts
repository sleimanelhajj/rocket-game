// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createSceneryImpact } from './scenery-impact';
import { Vector3, Group, InstancedMesh, Scene } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCityView, districtFrame } from './city-view';
import { buildRoute } from '@/sim/world/course-roads';
import { walkerPose } from './city-walkers';

const path = { x: 0, z: 0, dx: 60, dz: 0 };
const site = {
  name: 'Harbour',
  x: 0,
  z: 0,
  radius: 320,
  links: [
    buildRoute(
      [
        { x: 0, z: -200, halfWidth: 8 },
        { x: 0, z: -260, halfWidth: 8 },
      ],
      () => 0,
    ),
  ],
  roads: [{ x: 0, z: 0, width: 16, depth: 400 }],
  walkers: [path],
  objects: [{ x: 0, y: 0, z: 0, yaw: 0, model: 'Tower' }],
};
it('skips hidden district and tier matrix updates, then restores the same batches on return', async () => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const view = createCityView(scene, [site], async () => kit as Group);
  onTestFinished(view.dispose);
  const draw = (x: number) => view.update(true, { x, y: 0, z: 0 }, 1, 0);
  draw(0);
  await Promise.resolve();
  draw(0);
  const tower = scene.getObjectByName('Tower')!;
  const near = vi.spyOn(tower, 'updateMatrixWorld');
  const far = vi.spyOn(scene.getObjectByName('TowerFar')!, 'updateMatrixWorld');
  const streets = vi.spyOn(scene.getObjectByName('Streets')!, 'updateMatrixWorld');
  draw(6000);
  for (let i = 0; i < 10; i++) scene.updateMatrixWorld();
  expect([near, far, streets].map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0]);
  draw(1500);
  scene.updateMatrixWorld();
  expect(far).toHaveBeenCalledOnce();
  expect(near).not.toHaveBeenCalled();
  draw(0);
  scene.updateMatrixWorld();
  expect(scene.getObjectByName('Tower')).toBe(tower);
  expect(near).toHaveBeenCalledOnce();
  expect(far).toHaveBeenCalledOnce();
});

it('avoids pedestrian uploads on frozen frames and updates on impact, replay and reset', async () => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const view = createCityView(scene, [site], async () => kit as Group);
  onTestFinished(view.dispose);
  const at = { x: 0, y: 0, z: 0 };
  const draw = (time = 1, dt = 0) => view.update(true, at, time, dt);
  draw();
  await Promise.resolve();
  draw();
  const matrices = (scene.getObjectByName('Pedestrian') as InstancedMesh).instanceMatrix;
  const before = matrices.version;
  for (let i = 0; i < 10; i++) draw();
  expect(matrices.version - before).toBe(0);
  view.impact(at, 50, 1);
  draw(1, 0.5);
  expect(matrices.version - before).toBe(2);
  draw();
  expect(matrices.version - before).toBe(2);
  view.reset();
  draw();
  draw(0.5);
  expect(matrices.version - before).toBe(4);
});

it('defers loading outside streaming range, swaps tiers, freezes the damaged city, and disposes shared assets', async () => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const load = vi.fn(async () => kit as Group);
  const scene = new Scene();
  const view = createCityView(scene, [site], load);
  const draw = (x: number) => view.update(true, { x, y: 0, z: 0 }, 1, 0);
  const shown = () => {
    const names: string[] = [];
    scene.traverseVisible((o) => names.push(o.name));
    return names;
  };
  draw(15000);
  expect(load).not.toHaveBeenCalled();
  draw(3000);
  await vi.waitFor(() => {
    draw(3000);
    expect(shown()).toContain('TowerFar');
  });
  expect(shown()).not.toContain('Pedestrian');
  draw(100);
  expect(shown()).toEqual(expect.arrayContaining(['Tower', 'Streets', 'Intercity road', 'Pedestrian']));
  expect(shown()).not.toContain('TowerFar');
  const tower = scene.getObjectByName('Tower') as InstancedMesh;
  expect(tower.userData.impactKind).toBe('building');
  expect(tower.userData.box).toEqual([26, 72, 26]);
  view.impact({ x: 0, y: 0, z: 0 }, 30, 1);
  draw(5000);
  expect(shown()).toContain('Tower');
  view.reset();
  draw(15000);
  expect(shown()).not.toContain('Tower');
  expect(load).toHaveBeenCalledTimes(1);
  const dispose = vi.spyOn(tower.geometry, 'dispose');
  view.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});
it.each(['basic', 'full'])('keeps streets and buildings without pedestrian instances on %s', async (mode) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const view = createCityView(scene, [site], async () => kit as Group);
  onTestFinished(view.dispose);
  const focus = { x: 0, y: 0, z: 0 };
  await vi.waitFor(() => {
    view.update(true, focus, 1, 0);
    expect(scene.getObjectByName('Tower')).toBeDefined();
  });
  expect(scene.getObjectByName('Streets')).toBeDefined();
  expect(scene.getObjectByName('Pedestrian')).toBeUndefined();
  view.impact(focus, 150, 1);
  view.update(true, focus, 2, 1);
  expect(scene.getObjectByName('Pedestrian')).toBeUndefined();
});

it('uses position at impact, keeps fleeing people on the pavement and resets casualties', () => {
  const p = walkerPose(path, 0, 12);
  const hit = { x: p.x, z: 0, y: 0, reach: 10, time: 12, elapsed: 0.3 };
  expect(walkerPose(path, 0, 36, hit).fall).toBeGreaterThan(0);
  expect(walkerPose(path, 0, 36, { ...hit, elapsed: 2 }).scale).toBe(0);
  expect(walkerPose(path, 0, 12).scale).toBe(1);
  const survivor = walkerPose(path, 0, 36, { ...hit, x: p.x - 15, elapsed: 1 });
  expect(survivor.x).toBeGreaterThan(p.x + 2);
  expect(survivor.x).toBeLessThanOrEqual(60);
  expect(survivor.z).toBe(0);
  expect(walkerPose(path, 0, 12, { ...hit, y: 70 }).fall).toBe(0);
});

it('avoids kit work beyond the streaming range and stops a failed request loop', async () => {
  const load = vi.fn(async () => {
    throw Error('offline');
  });
  const view = createCityView(new Scene(), [site], load);
  const draw = (x: number) => view.update(true, { x, y: 0, z: 0 }, 0, 0);
  draw(8800);
  expect(load).not.toHaveBeenCalled();
  for (let i = 0; i < 20; i++) {
    draw(800);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(load).toHaveBeenCalledOnce();
  view.dispose();
});
it('shows the plaza below the title and fits the centre blocks in tall windows', () => {
  const { distanceScale, verticalOffset } = districtFrame(0.46, true);
  expect(distanceScale).toBeGreaterThan(4);
  expect(verticalOffset).toBeCloseTo(0.24);
  expect(districtFrame(0.46, true).near).toBeGreaterThanOrEqual(10);
  expect(districtFrame(1.8, false).distanceScale).toBeGreaterThan(2);
  expect(districtFrame(1.8, false).verticalOffset).toBe(0);
});

it('keeps rubble and hides ruined towers at both detail levels, restores after reset', async () => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const view = createCityView(scene, [site], async () => kit as Group);
  const damage = new Map([['0:0', { x: 0, y: 12, z: 0, radius: 14, power: 1.5, full: true }]]);
  const draw = (x: number) => view.update(true, { x, y: 0, z: 0 }, 1, 0, [], damage);
  draw(0);
  await vi.waitFor(() => {
    draw(0);
    expect(scene.getObjectByName('Tower')).toBeTruthy();
  });
  for (const [x, name] of [
    [0, 'Tower'],
    [1700, 'TowerFar'],
  ] as const) {
    draw(x);
    const tower = scene.getObjectByName(name) as InstancedMesh;
    expect(tower.instanceMatrix.array[5]).toBeLessThan(0.01);
    expect(scene.getObjectByName('Settled masonry')).toBeTruthy();
    const slabs = scene.getObjectByName('Settled slabs') as InstancedMesh;
    expect(slabs?.count).toBeGreaterThan(0);
    expect(slabs?.frustumCulled).toBe(true);
  }
  view.reset();
  draw(0);
  expect(scene.getObjectByName('Settled masonry')).toBeTruthy();
  draw(6000);
  scene.updateMatrixWorld();
  view.update(true, { x: 0, y: 0, z: 0 }, 1, 0, [], new Map());
  scene.updateMatrixWorld();
  expect((scene.getObjectByName('Tower') as InstancedMesh).instanceMatrix.array[5]).toBe(1);
  expect(scene.getObjectByName('Settled masonry')).toBeUndefined();
  view.dispose();
});

it('reduces facade work across neighbourhoods while preserving impact and saved lot indices', async () => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const objects = [-390, 0, 390].map((x) => ({ ...site.objects[0]!, x, model: 'Pinnacle' }));
  const view = createCityView(scene, [{ ...site, objects }], async () => kit as Group);
  const draw = (x: number) => view.update(true, { x, y: 0, z: 0 }, 1, 0);
  draw(390);
  await vi.waitFor(() => {
    draw(390);
    expect(scene.getObjectByName('Pinnacle')).toBeTruthy();
  });
  const towers: InstancedMesh[] = [];
  scene.traverseVisible((m) => {
    if (m.name === 'Pinnacle') towers.push(m as InstancedMesh);
  });
  expect(towers).toHaveLength(3);
  expect(towers[0]!.geometry.index!.count).toBeLessThan(towers[2]!.geometry.index!.count / 3);
  const at = { x: 390, y: 90, z: 0 };
  view.impact(at, 30, 0);
  const impact = createSceneryImpact(scene);
  impact.start(new Vector3(at.x, at.y, at.z), 30, 2);
  expect(scene.getObjectByName('impact-fragments')).toBeTruthy();
  expect(towers[2]!.instanceMatrix.array[5]).toBeLessThan(0.001);
  impact.reset();
  view.reset();
  const damage = new Map([['3900:0', { ...at, radius: 30, power: 2, full: true }]]);
  view.update(true, { ...at, x: 2000 }, 1, 0, [], damage);
  const far = scene.getObjectByName('PinnacleFar') as InstancedMesh;
  expect(far.instanceMatrix.array[5]).toBe(1);
  expect(far.instanceMatrix.array[37]).toBeLessThan(0.001);
  draw(390);
  expect(towers[2]!.instanceMatrix.array[5]).toBe(1);
  view.dispose();
});
