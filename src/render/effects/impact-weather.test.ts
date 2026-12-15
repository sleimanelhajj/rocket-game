import { DirectionalLight, Scene, Vector3, type Mesh } from 'three/webgpu';
import { createRng } from '@/core';
import { EFFECTS_CONFIG, EFFECTS_TIERS } from '@/config/effects';
import { skyAt } from '@/config/sky-weather';
import { cloudTile } from './cloud-tile';
import { createBillows, sampleBillows } from './impact-billows';
import { createImpactLight } from './impact-light';
import { createRocketEffects } from './rocket-effects';
import { createSurfaceResponse } from './surface-response';

const eye = new Vector3(1, 5, 13);
const at = new Vector3(5, 11, -6);
const off = { engineOn: false, throttle: 0, nozzle: at, exhaustDir: eye, velocity: new Vector3() };

it('tracks scene light in place and holds back dust on wet ground after the rain', () => {
  const sun = new DirectionalLight(0xffce97, 3);
  const lighting = createImpactLight(sun);
  const { key, fill } = lighting;
  lighting.setWeather(skyAt('day', 'clear', 0));
  const clear = key.r;
  const dust = lighting.dust;
  sun.intensity /= 2;
  lighting.setWeather(skyAt('day', 'after', 0));
  expect(lighting.key).toBe(key);
  expect(lighting.fill).toBe(fill);
  expect(key.r).toBeCloseTo(clear / 2);
  expect(key.g / key.r).toBeCloseTo(sun.color.g / sun.color.r);
  expect(lighting.rain).toBe(0);
  expect(lighting.dust).toBeLessThan(dust);
  const damp = lighting.dust;
  lighting.setWeather(skyAt('day', 'rain', 0));
  expect(lighting.dust).toBeLessThan(damp);
  expect(lighting.dust).toBeGreaterThan(0);
  sun.dispose();
});

it('carries the upper curls farther than the base without changing the fade or phase', () => {
  const group = createBillows(createRng(52));
  const high = group.find((b) => b.crown)!;
  const low = group.find((b) => b.core)!;
  sampleBillows(group, 0.88, eye, 0);
  const still = structuredClone(group);
  const x = high.x,
    z = high.z,
    baseX = low.x;
  const { alpha, heat } = high;
  sampleBillows(group, 0.88, eye, 1);
  const [wx, , wz] = EFFECTS_CONFIG.trail.windMps;
  expect((high.x - x) * wz).toBeCloseTo((high.z - z) * wx);
  expect(high.x - x).toBeGreaterThan(low.x - baseX);
  expect(high.alpha).toBe(alpha);
  expect(high.heat).toBe(heat);
  sampleBillows(group, 0.88, eye, 0);
  expect(group).toEqual(still);
});

it('derives height and two slopes in local space from the already fitted grid', () => {
  const terrain = vi.fn((x: number, z: number) => at.y + (x - at.x) * 0.24 - (z - at.z) * 0.15);
  const tile = cloudTile();
  const patch = createSurfaceResponse(EFFECTS_CONFIG.surface, tile, terrain);
  patch.start(at);
  terrain.mockClear();
  const tangent = new Vector3();
  for (const x of [-14.5, 0, 2.8]) {
    patch.groundPlane(x, 3, tangent);
    expect(tangent.x).toBeCloseTo(0.24);
    expect(tangent.z).toBeCloseTo(-0.15);
    expect(tangent.y).toBeCloseTo(0.24 * x - 0.45);
  }
  expect(terrain).not.toHaveBeenCalled();
  patch.dispose();
  tile.dispose();
});

it('keeps the same mesh, sheet and clock through three levels of detail', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const mesh = fx.root.getObjectByName('ground-impact') as Mesh;
  const sheet = fx.sheet;
  fx.setWeather(skyAt('day', 'rain', 0));
  fx.crashed('ground', at);
  fx.update(off, 0.25, eye);
  const high = mesh.count;
  fx.setTier(EFFECTS_TIERS.medium);
  fx.update(off, 0, eye);
  const medium = mesh.count;
  fx.setTier(EFFECTS_TIERS.low);
  fx.update(off, 0, eye);
  expect(mesh.count).toBeLessThan(medium);
  expect(medium).toBeLessThan(high);
  fx.setTier(EFFECTS_TIERS.high);
  fx.update(off, 0, eye);
  expect(mesh.count).toBe(high);
  expect(fx.root.getObjectByName('ground-impact')).toBe(mesh);
  expect(fx.sheet).toBe(sheet);
  fx.dispose();
});
