import { impactDetail } from './impact-detail';
import { InstancedMesh, Scene, Vector3 } from 'three/webgpu';
import { EFFECTS_TIERS } from '@/config/effects';
import { createRocketEffects } from './rocket-effects';

it('pauses grouped grains in one draw, trims them on Low and clears them on retry', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const origin = new Vector3();
  const off = { engineOn: false, throttle: 0, nozzle: origin, exhaustDir: origin, velocity: origin };
  fx.crashed('ground', origin);
  fx.update(off, 0.23);
  const sparks = fx.root.getObjectByName('impact-fragments') as InstancedMesh;
  expect(sparks.count).toBeGreaterThan(22);
  expect(sparks.count).toBeLessThanOrEqual(22 * 8);
  const poses = sparks.instanceMatrix.array.slice();
  fx.update(off, 0);
  expect(sparks.instanceMatrix.array).toEqual(poses);
  fx.update(off, 1.22);
  expect(sparks.count).toBeGreaterThan(0);
  expect(sparks.count).toBeLessThan(22);
  expect(sparks.visible).toBe(true);
  fx.setTier(EFFECTS_TIERS.low);
  fx.update(off, 0);
  expect(sparks.visible).toBe(false);
  fx.reset();
  expect(sparks.parent?.visible).toBe(false);
  fx.dispose();
});
it('uses bounded spark counts and a short-lived ground wave', () => {
  expect(['low', 'medium', 'high', 'ultra'].map((t) => impactDetail(t as 'low', 0.15).sparks)).toEqual([
    0, 10, 22, 36,
  ]);
  expect(impactDetail('high', 0.3).radius).toBeGreaterThan(impactDetail('high', 0.1).radius);
  expect(impactDetail('high', 1.5).alpha).toBe(0);
});

it('sends heavy fragments through a low bounce before they settle on the cached ground', async () => {
  const { debrisHeight } = await import('./impact-detail');
  expect(debrisHeight(0.42, 4, 0)).toBeGreaterThan(0.29);
  expect(debrisHeight(0.65, 4, 0)).toBeGreaterThanOrEqual(0.26);
  expect(debrisHeight(1.3, 4, 1.4)).toBeCloseTo(1.66);
  expect(debrisHeight(0.1, 4, -50)).toBeGreaterThan(0);
});
it('lands heavy pieces on sloped roads without resampling terrain during the blast', () => {
  const h = vi.fn((x: number, z: number) => 0.06 * x + 0.03 * z);
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high, undefined, h);
  const p = new Vector3();
  fx.crashed('ground', p);
  h.mockClear();
  fx.update({ engineOn: false, throttle: 0, nozzle: p, exhaustDir: p, velocity: p }, 1.56);
  expect(h).not.toHaveBeenCalled();
  const sparks = fx.root.getObjectByName('impact-fragments') as InstancedMesh;
  const positions = sparks.instanceMatrix.array;
  let settled = 0;
  for (let i = 0; i < sparks.count; i++) {
    const j = i * 16 + 12;
    const ground = positions[j]! * 0.06 + positions[j + 2]! * 0.03;
    if (Math.abs(positions[j + 1]! - ground - 0.26) < 0.015) settled++;
  }
  expect(settled).toBeGreaterThan(3);
  fx.dispose();
});
