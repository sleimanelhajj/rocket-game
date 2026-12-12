import { createLighting } from './lighting';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { GRAPHICS_TIERS } from '@/config/graphics';

it('extends tree shadow coverage and lifts skylight, restoring the original rig on Low', () => {
  const lights = createLighting(ENVIRONMENT_CONFIG, GRAPHICS_TIERS.low);
  const sky = lights.hemi.color.clone();
  for (const [tier, width] of [
    ['medium', 250],
    ['high', 380],
    ['ultra', 540],
  ] as const) {
    lights.applyQuality(GRAPHICS_TIERS[tier]);
    expect(lights.hemi.intensity).toBeCloseTo(1.8);
    expect(lights.hemi.color.equals(sky)).toBe(false);
    expect(lights.sun.shadow.camera.right).toBe(width);
    expect(lights.sun.shadow.camera.bottom).toBe(-width);
  }
  lights.applyQuality(GRAPHICS_TIERS.low);
  expect(lights.hemi.color.equals(sky)).toBe(true);
  expect(lights.sun.castShadow).toBe(false);
  lights.dispose();
});
