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
