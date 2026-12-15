import { BufferAttribute, Color, LineSegments, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { getGraphicsSettings } from '@/config/graphics';
import { rainAtHeight, skyAt, WEATHER_OPTIONS } from '@/config/sky-weather';
import { createIslandWorld } from '@/sim/world';
import { createIslandEnvironment } from './island-environment';
import { createCloudField, createRain } from './weather-effects';

it('shares a small reproducible cloud field across all sky directions', () => {
  const first = createCloudField();
  const second = createCloudField();
  try {
    const density = first.image.data;
    if (!density) throw new Error('Missing cloud density');
    expect(density.byteLength).toBe(16384);
    expect(density).toEqual(second.image.data);
    expect(Math.max(...density) - Math.min(...density)).toBeGreaterThan(128);
  } finally {
    first.dispose();
    second.dispose();
  }
});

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

it('separates precipitation, wet ground, mist and wind and recovers after a front', () => {
  const values = WEATHER_OPTIONS.map((weather) => skyAt('day', weather, 0));
  expect(new Set(values.map((state) => JSON.stringify(state))).size).toBe(8);
  for (let s = 0; s < 180; s++) values.push(skyAt('day', 'auto', s));
  for (const { cloud, rain, mist, wetness, wind } of values) {
    expect(Math.max(cloud, rain, mist, wetness, wind)).toBeLessThanOrEqual(1);
    expect(Math.min(cloud, rain, mist, wetness, wind)).toBeGreaterThanOrEqual(0);
    expect(wetness).toBeGreaterThanOrEqual(rain);
  }
  const drizzle = skyAt('day', 'drizzle', 0);
  expect(drizzle.rain).toBeGreaterThan(0);
  expect(drizzle.rain).toBeLessThan(skyAt('day', 'rain', 0).rain);
  expect(skyAt('day', 'mist', 0)).toMatchObject({ mist: 1, rain: 0 });
  for (const dry of [skyAt('day', 'after', 0), skyAt('day', 'auto', 168)]) {
    expect(dry.rain).toBe(0);
    expect(dry.wetness).toBeGreaterThan(0.5);
  }
  expect(skyAt('day', 'auto', 190).wetness).toBe(0);
});

it('blends a live choice, freezes mid-blend and dries wet surfaces after the sky clears', () => {
  const scene = new Scene();
  const field = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 50 });
  const env = createIslandEnvironment(scene, field, getGraphicsSettings('medium', { vegetation: 'off' }));
  try {
    const day = env.updateSky('day', 'clear', 0);
    const beam = env.sun.intensity;
    const radius = env.sun.shadow.radius;
    const change = env.updateSky('sunset', 'rain', 0.825);
    expect(change.daylight).toBeCloseTo(0.5);
    expect(change.rain).toBeCloseTo(0.5);
    expect(env.updateSky('sunset', 'rain', 0)).toEqual(change);
    const interrupted = env.updateSky('day', 'drizzle', 0.01);
    expect(interrupted.rain).toBeCloseTo(change.rain, 3);
    const rain = env.updateSky('day', 'rain', 2);
    expect(rain.rain).toBe(1);
    expect(env.sun.intensity).toBeLessThan(0.2 * beam);
    expect(env.sun.shadow.radius).toBeGreaterThan(radius);
    const drying = env.updateSky('day', 'clear', 2);
    expect(drying.rain).toBe(0);
    expect(drying.wetness).toBeGreaterThan(0.5);
    expect(env.sun.intensity).toBeCloseTo(beam);
    expect(env.updateSky('day', 'clear', 20)).toEqual(day);
  } finally {
    env.dispose();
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
    expect(geometry.drawRange.count).toBe(1344 * 2);
    const firstY = position.getY(0);
    fx.update(camera, 35, 0.5, 'medium');
    expect(geometry.drawRange.count).toBe(464 * 2);
    expect(position.version).toBe(version);
    fx.update(camera, 35.01, 1, 'high');
    expect(geometry.drawRange.count).toBe(896 * 2);
    expect(position.getY(0)).not.toEqual(firstY);
    expect(geometry.getAttribute('position')).toBe(position);
  } finally {
    fx.dispose();
  }
});

it('leans rain into the wind and against camera travel while bounding streak size on a camera cut', () => {
  const rain = createRain();
  const eye = new Vector3(0, 20, 0);
  const position = rain.lines.geometry.getAttribute('position');
  const streak = () =>
    new Vector3().fromBufferAttribute(position, 1).sub(new Vector3().fromBufferAttribute(position, 0));
  try {
    rain.setWind(1);
    rain.update(eye, 1, 1, 'high');
    expect(streak().x).toBeGreaterThan(0);
    expect(streak().y).toBeLessThan(0);
    eye.x += 0.4;
    rain.update(eye, 1.02, 1, 'high');
    expect(streak().x).toBeLessThan(0);
    eye.z += 10000;
    rain.update(eye, 1.04, 1, 'high');
    expect(streak().length()).toBeLessThan(0.3);
    expect(streak().z).toBeGreaterThan(0);
  } finally {
    rain.dispose();
  }
});

it('keeps the sky, sun, rain, shadow culling and live quality changes in sync', () => {
  const scene = new Scene();
  const field = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  field.heightfield.heights.fill(20);
  const high = getGraphicsSettings('high', { vegetation: 'off' });
  const env = createIslandEnvironment(scene, field, high);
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
    expect(rain.visible).toBe(true);
    expect(rain.geometry.drawRange.count).toBe(128 * 2);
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
