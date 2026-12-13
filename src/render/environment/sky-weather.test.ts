import { BufferAttribute, Color, LineSegments, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { getGraphicsSettings } from '@/config/graphics';
import { rainAtHeight, skyAt } from '@/config/sky-weather';
import { createSandboxWorld } from '@/sim/world';
import { createSandboxEnvironment } from './sandbox-environment';
import { createRain } from './weather-effects';

it('loops the sun and weather independently without a jump and holds manual choices', () => {
  const first = skyAt('auto', 'auto', 0);
  expect(first.daylight).toBe(1);
  expect(first.rain).toBe(0);
  expect(first.cloud).toBeGreaterThan(0);
  expect(skyAt('auto', 'auto', 480).daylight).toBeCloseTo(first.daylight);
  expect(skyAt('auto', 'auto', 180).cloud).toBeCloseTo(first.cloud);
  expect(skyAt('auto', 'clear', 240).daylight).toBeLessThan(0.1);
  expect(skyAt('day', 'auto', 45).cloud).toBeCloseTo(0);
  expect(skyAt('day', 'auto', 135).rain).toBeCloseTo(1);
  expect(skyAt('day', 'auto', 134).daylight).toBe(1);
  expect(skyAt('morning', 'cloudy', 1)).toEqual(skyAt('morning', 'cloudy', 125));
  expect(skyAt('morning', 'clear', 0).azimuthDeg).toBeLessThan(first.azimuthDeg);
  expect(skyAt('sunset', 'clear', 0).azimuthDeg).toBeGreaterThan(first.azimuthDeg);
  let last = 0;
  for (let s = 45; s <= 135; s++) {
    const { cloud, rain } = skyAt('sunset', 'auto', s);
    expect(cloud).toBeGreaterThanOrEqual(rain);
    expect(rain).toBeGreaterThanOrEqual(last);
    expect(rain - last).toBeLessThan(0.07);
    last = rain;
  }
});

it('fades precipitation at the cloud ceiling', () => {
  expect(rainAtHeight(0.8, -2)).toBe(0.8);
  expect(rainAtHeight(0.8, 1200)).toBe(0.8);
  expect(rainAtHeight(0.8, 1500)).toBeCloseTo(0.4);
  expect(rainAtHeight(0.8, 1800)).toBe(0);
  expect(rainAtHeight(1, 9000)).toBe(0);
});

it('reuses the rain buffer on pause and adjusts the streak count on quality changes', () => {
  const fx = createRain();
  const camera = new Vector3(0, 500, 0);
  const geometry = fx.lines.geometry;
  try {
    fx.update(camera, 35, 1, 'ultra');
    const position = geometry.getAttribute('position') as BufferAttribute;
    const version = position.version;
    expect(geometry.drawRange.count).toBe(768 * 2);
    const firstY = position.getY(0);
    fx.update(camera, 35, 0.5, 'medium');
    expect(geometry.drawRange.count).toBe(320 * 2);
    expect(position.version).toBe(version);
    fx.update(camera, 35.01, 1, 'high');
    expect(geometry.drawRange.count).toBe(560 * 2);
    expect(position.getY(0)).not.toEqual(firstY);
    expect(geometry.getAttribute('position')).toBe(position);
  } finally {
    fx.dispose();
  }
});

it('keeps the sky, sun, rain, shadow culling and live quality changes in sync', () => {
  const scene = new Scene();
  const field = createSandboxWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  field.heightfield.heights.fill(20);
  const high = getGraphicsSettings('high', { vegetation: 'off' });
  const env = createSandboxEnvironment(scene, field, high);
  const camera = new PerspectiveCamera();
  camera.position.set(1, 705, 2);
  const frame = () => env.update(camera.position, camera);
  const sky = () => env.root.getObjectByName('sky') as SkyMesh;
  const fog = () => (scene.background as Color).getHex();
  try {
    const atStart = env.updateSky('auto', 'auto', 23);
    expect(env.updateSky('auto', 'auto', 0)).toEqual(atStart);
    env.updateSky('day', 'clear', 0);
    frame();
    expect(env.sun.intensity).toBeCloseTo(ENVIRONMENT_CONFIG.lighting.sunIntensity);
    const clear = fog();
    expect(sky().cloudCoverage.value).toBe(0);
    expect(env.sun.shadow.autoUpdate).toBe(true);
    env.updateSky('sunset', 'rain', 0);
    frame();
    const rain = env.root.getObjectByName('rain') as LineSegments;
    const direction = new Vector3().subVectors(env.sun.position, camera.position).normalize();
    expect(direction.distanceTo(sky().sunPosition.value)).toBeLessThan(1e-5);
    expect(env.sun.shadow.autoUpdate).toBe(false);
    camera.position.y = 610;
    frame();
    expect(env.sun.shadow.autoUpdate).toBe(true);
    expect(fog()).not.toBe(clear);
    expect(sky().cloudCoverage.value).toBeGreaterThan(0.7);
    expect(rain.visible).toBe(true);
    expect(rain.position).toEqual(camera.position);
    camera.position.y = 2500;
    frame();
    expect(rain.visible).toBe(false);
    camera.position.y = 40;
    env.setQuality(getGraphicsSettings('low', { clouds: false, fog: false }));
    frame();
    expect(scene.fogNode).toBeNull();
    expect(sky()).toBeUndefined();
    expect(rain.visible).toBe(false);
    env.setQuality(getGraphicsSettings('high', { clouds: false, vegetation: 'off' }));
    frame();
    expect(sky().cloudCoverage.value).toBe(0);
    expect(rain.visible).toBe(true);
    env.setQuality(high);
    expect(sky().cloudCoverage.value).toBeGreaterThan(0.7);
    env.updateSky('day', 'clear', 0);
    frame();
    expect(fog()).toBe(clear);
    expect(rain.visible).toBe(false);
    const release = vi.spyOn(rain.geometry, 'dispose');
    env.dispose();
    expect(release).toHaveBeenCalledOnce();
  } finally {
    if (scene.children.length > 0) env.dispose();
  }
});
