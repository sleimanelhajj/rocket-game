/** Horizontal island scale for Distance Run. Spec: environment-sandbox.md §2.3. */
import { sampleHeightBilinear } from './heightfield';
import type { SandboxWorld } from './sandbox-world';

const HORIZONTAL_SCALE = 20;

/** Share all height and mask samples. The pad's clearance, elevations and sea level stay in metres. */
export function createDistanceWorld(world: SandboxWorld): SandboxWorld {
  const pad = world.launchPad;
  const halfExtent = world.halfExtent * HORIZONTAL_SCALE;
  const heightfield = {
    ...world.heightfield,
    halfExtentM: halfExtent,
    cellSizeM: world.heightfield.cellSizeM * HORIZONTAL_SCALE,
  };
  return {
    ...world,
    halfExtent,
    heightfield,
    launchPad: { ...pad, x: pad.x * HORIZONTAL_SCALE, z: pad.z * HORIZONTAL_SCALE },
    groundHeightAt: (x, z) => sampleHeightBilinear(heightfield, x, z),
  };
}
