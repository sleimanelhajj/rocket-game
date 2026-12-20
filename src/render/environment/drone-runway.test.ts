import { Box3, Group, Mesh, Scene } from 'three/webgpu';
import { getGraphicsSettings } from '@/config/graphics';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createIslandWorld } from '@/sim/world';
import { createVerge } from './verge';
import { createIslandEnvironment } from './island-environment';
import { readArtwork } from '../missile/asset-fixture';
import { onStrip, launchSurface, rocketPlume, createDroneRunway } from './drone-runway';

it('clears vegetation only in the runway footprint with a small shoulder margin', () => {
  expect(onStrip(16.9, -75)).toBe(true);
  expect(onStrip(-17, 64)).toBe(true);
  expect(onStrip(-21, 0)).toBe(false);
  expect(onStrip(0, -81)).toBe(false);
});

it('selects the flat pad, rail and four runway starts without changing rockets', () => {
  for (let i = 0; i < 6; i++) {
    expect(launchSurface(false, i)).toBe('rail');
    expect(launchSurface(true, i)).toBe(i === 0 ? 'pad' : i === 1 ? 'rail' : 'runway');
    expect(rocketPlume(true, i, 0.1, false)).toBe(i === 1);
    expect(rocketPlume(true, i, 0.6, false)).toBe(false);
    expect(rocketPlume(false, i, 5, false)).toBe(true);
  }
  expect(rocketPlume(true, 2, 4, true)).toBe(true);
});

it('places the authored threshold behind the wheels with room to rotate and restores the pad', async () => {
  const scene = new Scene();
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  const env = createIslandEnvironment(scene, world, getGraphicsSettings('low', { vegetation: 'off' }));
  const marker = env.root.getObjectByName('launch-pad')!;
  const model = (await readArtwork('assets/models/drone-runway.glb')).scene;
  const strip = createDroneRunway(model, world.launchPad);
  scene.add(model);
  expect(model.visible).toBe(false);
  const pad = world.launchPad;
  const asphalt = model.getObjectByName('Runway')!;
  expect(asphalt).toBeInstanceOf(Mesh);
  expect((asphalt as Mesh).geometry.attributes.uv).toBeTruthy();
  model.updateMatrixWorld();
  const bounds = new Box3().setFromObject(asphalt, true);
  expect(bounds.max.y).toBeCloseTo(pad.heightM + ENVIRONMENT_CONFIG.launchPad.markerLiftM, 2);
  expect(bounds.min.x).toBeCloseTo(pad.x - 17);
  expect(bounds.min.z).toBeCloseTo(pad.z - 76);
  expect(bounds.max.z).toBeCloseTo(pad.z + 64);
  for (const show of [true, true, false, true, false]) {
    strip.show(show, env);
    expect(marker.visible).toBe(!show);
    expect(model.visible).toBe(show);
  }
  strip.dispose();
  expect(model.parent).toBeNull();
  env.dispose();
});

it('preserves shore vegetation outside the strip when the circular verge is hidden', () => {
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  const root = new Group();
  const verge = createVerge(root, 22);
  const at = { x: world.launchPad.x, y: world.launchPad.heightM, z: world.launchPad.z };
  verge.update(world, at, true);
  const grass = root.getObjectByName('Meadow verge and loose aggregate')!;
  expect(grass.visible).toBe(true);
  verge.update(world, at, true, undefined, true);
  expect(grass.visible).toBe(false);
  verge.update({ ...world, groundHeightAt: () => 0 }, { x: 0, y: 1, z: 0 }, true, undefined, true);
  expect(root.getObjectByName('Reed beds and wet shingle')?.visible).toBe(true);
  verge.dispose();
});
