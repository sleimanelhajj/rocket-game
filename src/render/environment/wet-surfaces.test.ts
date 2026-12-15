import { readFileSync } from 'node:fs';
import { Color, Group, Mesh, Scene, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skyAt } from '@/config/sky-weather';
import { roadMaterial } from './road-surface';
import { createWetSurfaces, roadWeather, surfaceAtlas, wetFor } from './wet-uniforms';
import { createLocalReflection } from './wet-local';

it('keeps water depth and live rain distinct, with one shared atlas per environment', () => {
  const weather = uniform(new Vector3());
  const scene = new Scene();
  const other = new Scene();
  const controller = createWetSurfaces(scene, weather);
  const binding = wetFor(weather)!;
  expect(roadWeather(scene)).toBe(binding);
  expect(roadWeather(other)).toBeUndefined();
  const asphalt = roadMaterial(scene, 'asphalt');
  const gravel = roadMaterial(scene, 'gravel');
  for (const road of [asphalt, gravel]) {
    expect(road.normalNode).toBeTruthy();
    expect(road.emissiveNode).toBeTruthy();
    expect(road.roughnessNode).toBeTruthy();
    road.dispose();
  }
  for (const preset of ['rain', 'after', 'clear'] as const) {
    const state = skyAt('day', preset, 0);
    weather.value.set(state.wetness, state.cloud, 12);
    controller.update(state, new Vector3(0, 1, 0), new Color(0x8ba1b6), 'high');
    expect(binding.rain.value).toBe(preset === 'rain' ? 1 : 0);
    expect(binding.damp).toBe(preset !== 'clear');
  }
  const release = [binding.local.map, binding.atlas].map((t) => vi.spyOn(t, 'dispose'));
  controller.dispose();
  expect(wetFor(weather)).toBeUndefined();
  expect(roadWeather(scene)).toBeUndefined();
  release.forEach((spy) => expect(spy).toHaveBeenCalledOnce());
});

it('bakes stable uneven depressions and staggers the rain cells independently', () => {
  const first = surfaceAtlas();
  const second = surfaceAtlas();
  const { width } = first.image;
  const data = first.image.data as Uint8Array;
  expect(Buffer.from(data).equals(Buffer.from(second.image.data as Uint8Array))).toBe(true);
  const clocks = new Set<number>();
  let deep = 0;
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const i = (x + y * width) * 4;
      if (data[i]! > 148) deep++;
      if (x % 16 || y % 16) continue;
      clocks.add(data[i + 3]!);
      expect(data[i + 3]).toBe(data[i + 3 + 4 * (15 + 15 * width)]);
    }
  }
  expect(clocks.size).toBeGreaterThan(128);
  expect(deep / width ** 2).toBeGreaterThan(0.12);
  expect(deep / width ** 2).toBeLessThan(0.49);
  first.dispose();
  second.dispose();
});

it('projects nearby station colours once per viewpoint and preserves pad-local alignment on world changes', async () => {
  const scene = new Scene();
  const local = createLocalReflection(scene);
  const yard = new Group();
  yard.name = 'Apron service yard';
  yard.position.set(0, 12, 52000);
  scene.add(yard);
  const bytes = readFileSync('public/assets/models/range-apron.glb');
  const station = (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
  station.traverse((node) => {
    if (node instanceof Mesh) node.castShadow = true;
  });
  station.position.set(-11, 0, -6);
  yard.add(station);
  const camera = new Vector3(1, 1.5, 4).add(yard.position);
  local.update(camera);
  const original = Buffer.from(local.map.image.data as Uint8Array);
  const area = original.filter((byte, i) => i % 4 === 3 && byte > 0).length;
  expect(area).toBeGreaterThan(50);
  expect(area).toBeLessThan(local.map.image.width ** 2 / 6);
  const version = local.map.version;
  local.update(camera);
  expect(local.map.version).toBe(version);
  camera.z -= 52000;
  yard.position.z -= 52000;
  local.update(camera);
  expect(local.map.version).toBe(version);
  camera.x += 5;
  local.update(camera);
  expect(original.equals(Buffer.from(local.map.image.data as Uint8Array))).toBe(false);
  local.map.dispose();
});
