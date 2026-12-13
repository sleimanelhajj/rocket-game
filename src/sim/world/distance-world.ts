/** Horizontal island scale for Distance Run. Spec: environment-sandbox.md §2.3. */
import { sampleHeight, type Heightfield } from './heightfield';
import { distanceRelief } from './distance-relief';
import type { SandboxWorld } from './sandbox-world';
import { prepareTargets } from './target-course';

export const HORIZONTAL_SCALE = 20;

/** Share the erosion and depth data while keeping Play's heightfield immutable. */
export function createDistanceWorld(
  world: SandboxWorld,
  heights = distanceRelief(world, HORIZONTAL_SCALE),
): SandboxWorld {
  const pad = world.launchPad;
  const halfExtent = world.halfExtent * HORIZONTAL_SCALE;
  const heightfield: Heightfield = {
    ...world.heightfield,
    heights,
    interpolation: 'triangles',
    halfExtentM: halfExtent,
    cellSizeM: world.heightfield.cellSizeM * HORIZONTAL_SCALE,
  };
  const course: SandboxWorld = {
    ...world,
    halfExtent,
    heightfield,
    launchPad: { ...pad, x: pad.x * HORIZONTAL_SCALE, z: pad.z * HORIZONTAL_SCALE },
    groundHeightAt: (x, z) => sampleHeight(heightfield, x, z),
  };
  return { ...course, targets: prepareTargets(course) };
}
