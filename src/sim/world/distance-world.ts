/** Horizontal island scale for Distance Run. Spec: island-environment.md §2.3. */
import { sampleHeight, type Heightfield } from './heightfield';
import { distanceRelief } from './distance-relief';
import type { IslandWorld } from './island-world';
import { prepareTargets } from './target-course';
import { citySites, type CitySite } from '@/config/city-sites';

export const HORIZONTAL_SCALE = 6.75;

/** Share the erosion and depth data while keeping the base heightfield immutable. */
export function createDistanceWorld(
  world: IslandWorld,
  heights = distanceRelief(world, HORIZONTAL_SCALE),
): IslandWorld & { readonly cities: readonly CitySite[] } {
  const pad = world.launchPad;
  const halfExtent = world.halfExtent * HORIZONTAL_SCALE;
  const heightfield: Heightfield = {
    ...world.heightfield,
    heights,
    interpolation: 'triangles',
    halfExtentM: halfExtent,
    cellSizeM: world.heightfield.cellSizeM * HORIZONTAL_SCALE,
  };
  const course: IslandWorld = {
    ...world,
    halfExtent,
    heightfield,
    launchPad: { ...pad, x: pad.x * HORIZONTAL_SCALE, z: pad.z * HORIZONTAL_SCALE },
    groundHeightAt: (x, z) => sampleHeight(heightfield, x, z),
  };
  const prepared = { ...course, targets: prepareTargets(course) };
  return { ...prepared, cities: citySites(prepared) };
}
