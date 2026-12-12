import { PerspectiveCamera, Scene, Vector3, Vector4 } from 'three/webgpu';
import { createRng } from '@/core';
import { EFFECTS_CONFIG, EFFECTS_TIERS } from '@/config/effects';
import { padDust } from './emitters';
import { projectHeat } from './heat-shimmer';
import { createRocketEffects } from './rocket-effects';

const burn = {
  engineOn: true,
  throttle: 1,
  nozzle: new Vector3(0, 0, -10),
  exhaustDir: new Vector3(0, 0, 1),
  velocity: new Vector3(),
};

it('adds a seeded, low, outward-moving curtain of grit on Medium and above', () => {
  const at = { x: 3, y: 0, z: 8 };
  const dust = () => padDust(createRng(8), at, 24, EFFECTS_CONFIG.dust);
  expect(dust()).toEqual(dust());
  expect(dust()).toHaveLength(24);
  for (const p of dust()) {
    const dx = p.x - at.x,
      dz = p.z - at.z;
    expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(1.5);
    expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(3);
    expect(p.vx * dx + p.vz * dz).toBeGreaterThan(0);
    expect(p.vy).toBeLessThanOrEqual(0.6);
    expect(p.y).toBeCloseTo(0.18);
  }
});

it('updates the two visual budgets without changing the initial blast', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
  for (const [tier, count, shimmer] of [
    ['low', 0, false],
    ['medium', 24, false],
    ['high', 40, true],
    ['ultra', 40, true],
    ['low', 0, false],
  ] as const) {
    fx.reset();
    fx.setTier(EFFECTS_TIERS[tier]);
    fx.launched({ x: 0, y: 0, z: 0 });
    expect(fx.counts().smoke).toBe(EFFECTS_CONFIG.blast.puffs + count);
    expect(Boolean(fx.heat)).toBe(shimmer);
  }
  fx.dispose();
});

it('locates refraction behind the nozzle, freezes with the game and switches off cleanly', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  fx.update(burn, 0.125);
  expect(fx.heat?.center.z).toBeCloseTo(-6.2);
  expect(fx.heat?.strength).toBe(1);
  fx.update(burn, 0);
  expect(fx.heat?.timeS).toBe(0.125);
  fx.update({ ...burn, propulsion: 'cruise' }, 0.1);
  expect(fx.heat?.strength).toBeCloseTo(0.55);
  fx.update({ ...burn, engineOn: false }, 0.1);
  expect(fx.heat?.strength).toBe(0);
  fx.update(burn, 0.1);
  fx.reset();
  expect(fx.heat?.strength).toBe(0);
  fx.dispose();
});

it('projects to UV with a bounded radius and rejects points behind the camera', () => {
  const camera = new PerspectiveCamera(60, 2, 0.5, 100);
  const output = new Vector4();
  const center = new Vector3(0, 0, -20);
  projectHeat(center, 1, camera, output);
  expect(output.x).toBeCloseTo(0.5);
  expect(output.y).toBeCloseTo(0.5);
  expect(output.w).toBeCloseTo(20);
  const radius = output.z;
  expect(radius).toBeGreaterThan(0);
  projectHeat(center.set(0, 1, -40), 1, camera, output);
  expect(output.y).toBeLessThan(0.5);
  expect(output.z).toBeCloseTo(radius / 2);
  projectHeat(center.set(0, 0, -1), 1, camera, output);
  expect(output.z).toBeCloseTo(0.12);
  projectHeat(center.set(0, 0, 3), 1, camera, output);
  expect(output.z).toBe(0);
});
