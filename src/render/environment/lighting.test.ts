import { Vector3 } from 'three/webgpu';
import { createLighting } from './lighting';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { GRAPHICS_TIERS } from '@/config/graphics';

it('extends tree shadow coverage with restrained hemisphere fill, restoring the original rig on Low', () => {
  const lights = createLighting(ENVIRONMENT_CONFIG, GRAPHICS_TIERS.low);
  const sky = lights.hemi.color.clone();
  for (const [tier, width] of [
    ['medium', 250],
    ['high', 380],
    ['ultra', 540],
  ] as const) {
    lights.applyQuality(GRAPHICS_TIERS[tier]);
    expect(lights.hemi.intensity).toBeCloseTo(0.82);
    expect(lights.hemi.color.equals(sky)).toBe(false);
    expect(lights.sun.shadow.camera.right).toBe(width);
    expect(lights.sun.shadow.camera.bottom).toBe(-width);
  }
  lights.applyQuality(GRAPHICS_TIERS.low);
  expect(lights.hemi.color.equals(sky)).toBe(true);
  expect(lights.sun.castShadow).toBe(false);
  lights.dispose();
});

it('keeps every shadow frame until the full shadow box clears the receiver ceiling', () => {
  const lights = createLighting(ENVIRONMENT_CONFIG, GRAPHICS_TIERS.high);
  const { sun } = lights;
  const { shadow } = sun;
  const peak = 470;
  lights.setSurfaceCeiling(peak);
  const focus = { x: 20, y: 0, z: -40 };
  lights.follow(focus);
  sun.updateMatrixWorld();
  shadow.updateMatrices(sun);
  const bottom = new Vector3(-1, -1, 1).unproject(shadow.camera).y;
  // The frustum centre is offset by at most half a texel from its conservative bound.
  const offset = ((shadow.camera.view?.offsetY ?? 0) * 2 * shadow.camera.top) / shadow.mapSize.y;
  const boundary = peak + 100 - bottom - offset * Math.hypot(lights.sunDir.x, lights.sunDir.z);
  for (let i = 0; i < 3; i++) {
    shadow.needsUpdate = false;
    lights.follow({ ...focus, y: boundary - 0.01 });
    expect(shadow.autoUpdate).toBe(true);
    expect(shadow.intensity).toBe(1);
  }
  shadow.needsUpdate = true;
  for (const y of [boundary + 0.01, 4000, 12000]) {
    lights.follow({ ...focus, y });
    expect(sun.target.position.y).toBe(y);
    expect(sun.castShadow).toBe(true);
    expect(shadow.needsUpdate || shadow.autoUpdate).toBe(false);
    expect(shadow.intensity).toBe(0);
  }
  lights.follow({ ...focus, y: boundary - 1 });
  expect(shadow.autoUpdate).toBe(true);
  expect(shadow.intensity).toBe(1);
  lights.dispose();
});

it('rechecks coverage on a live shadow setting change at the same altitude', () => {
  const lights = createLighting(ENVIRONMENT_CONFIG, GRAPHICS_TIERS.high);
  lights.setSurfaceCeiling(470);
  lights.follow({ x: 0, y: 1660, z: 0 });
  const { shadow } = lights.sun;
  expect(shadow.autoUpdate).toBe(false);
  lights.applyQuality(GRAPHICS_TIERS.ultra);
  expect(shadow.autoUpdate).toBe(true);
  expect(shadow.intensity).toBe(1);
  lights.applyQuality(GRAPHICS_TIERS.low);
  lights.follow({ x: 0, y: 30, z: 0 });
  expect(lights.sun.castShadow).toBe(false);
  expect(shadow.autoUpdate).toBe(false);
  lights.applyQuality(GRAPHICS_TIERS.medium);
  expect(shadow.autoUpdate).toBe(true);
  lights.dispose();
});

it('keeps the shadow grid stationary on subtexel motion and eases back to full range', () => {
  const lights = createLighting(ENVIRONMENT_CONFIG, GRAPHICS_TIERS.high);
  const { sun } = lights;
  const { shadow } = sun;
  const pad = new Vector3(0, 12, 52000);
  const sample = (x: number) => {
    lights.follow({ x, y: 12, z: pad.z }, pad);
    sun.updateMatrixWorld();
    shadow.updateMatrices(sun);
    return pad.clone().applyMatrix4(shadow.matrix).multiplyScalar(shadow.mapSize.x);
  };
  const p = sample(0);
  expect(shadow.camera.zoom).toBe(4);
  expect(shadow.normalBias).toBeCloseTo(0.04);
  for (const x of [0.001, 0.03, 0.1, 4.2, 23]) {
    const delta = sample(x).sub(p);
    expect(delta.x).toBeCloseTo(Math.round(delta.x), 6);
    expect(delta.y).toBeCloseTo(Math.round(delta.y), 6);
  }
  sample(90);
  expect(shadow.camera.zoom).toBeGreaterThan(1);
  expect(shadow.camera.zoom).toBeLessThan(4);
  sample(230);
  expect(shadow.camera.zoom).toBe(1);
  lights.dispose();
});
