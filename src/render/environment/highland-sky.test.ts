import { DataTexture, EquirectangularReflectionMapping, RepeatWrapping, Scene } from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { getGraphicsSettings } from '@/config/graphics';
import { createSandboxWorld } from '@/sim/world';
import { createSandboxEnvironment } from './sandbox-environment';
import { createRidgeProfile } from './highland-sky';

it('keeps one linear sky and ground probe across changing weather, quality and world views', () => {
  const scene = new Scene();
  const original = new DataTexture();
  scene.environment = original;
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 50 });
  const env = createSandboxEnvironment(scene, world, getGraphicsSettings('high', { vegetation: 'off' }));
  const probe = scene.environment as DataTexture;
  expect(probe).not.toBe(original);
  expect(probe.mapping).toBe(EquirectangularReflectionMapping);
  expect(probe.image.width).toBe(256);
  expect(probe.image.height).toBe(128);
  const release = vi.spyOn(probe, 'dispose');
  const data = probe.image.data;
  if (!data) throw new Error('Missing probe radiance');
  // Blue sky above the muted ground, warm side light near the sun.
  const sky = 4 * 256 * 120;
  expect(data[sky + 2]).toBeGreaterThan(data[sky]!);
  expect(data[sky + 2]).toBeGreaterThan(data[2]!);
  env.updateSky('day', 'clear', 0);
  const intensity = scene.environmentIntensity;
  const rotation = scene.environmentRotation.y;
  env.updateSky('sunset', 'rain', 0);
  expect(scene.environmentIntensity).toBeLessThan(intensity);
  expect(scene.environmentRotation.y).toBeGreaterThan(rotation);
  env.setQuality(getGraphicsSettings('low'));
  expect(scene.environment).toBe(original);
  expect(release).not.toHaveBeenCalled();
  env.setQuality(getGraphicsSettings('medium', { vegetation: 'off' }));
  expect(scene.environment).toBe(probe);
  env.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(scene.environment).toBe(original);
  expect(scene.environmentIntensity).toBe(1);
  original.dispose();
});

it('leaves the Low scene free of a reflection map until a longer view is requested', () => {
  const scene = new Scene();
  const world = createSandboxWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 50 });
  const env = createSandboxEnvironment(scene, world, getGraphicsSettings('low'));
  env.updateSky('morning', 'rain', 15);
  expect(scene.environment).toBeNull();
  env.setQuality(getGraphicsSettings('low', { viewDistance: 'far' }));
  expect(scene.environment?.name).toBe('highland-daylight');
  env.dispose();
  expect(scene.environment).toBeNull();
});

it('wraps two reproducible ridgelines around the full azimuth', () => {
  const a = createRidgeProfile();
  const b = createRidgeProfile();
  expect(a.wrapS).toBe(RepeatWrapping);
  expect(a.image.width).toBe(1024);
  expect(a.image.data).toEqual(b.image.data);
  for (const channel of [0, 1]) {
    const samples = Array.from(a.image.data ?? []).filter((_, i) => i % 4 === channel);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(64);
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(16);
  }
  a.dispose();
  b.dispose();
});
