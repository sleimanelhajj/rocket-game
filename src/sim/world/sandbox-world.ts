import { ENVIRONMENT_CONFIG, type EnvironmentConfig } from '@/config/environment';
import { generateHeightfield, sampleHeightBilinear, type Heightfield } from './heightfield';
import type { WorldQuery } from './types';
import type { HeightmapMeta } from './heightmap-asset';
import type { TerrainMasks } from './terrain-masks';
import type { CourseTarget } from '@/config/target-course';

/** Flat launch area (world meters). */
export interface LaunchPad {
  readonly x: number;
  readonly z: number;
  /** Ground height of the flat area. */
  readonly heightM: number;
  /** Radius within which the ground is exactly flat. */
  readonly flatRadiusM: number;
}

/** WorldQuery plus the data the renderer needs to build the same terrain. */
export interface SandboxWorld extends WorldQuery {
  readonly roadClearance?: (x: number, z: number) => boolean;
  readonly targets?: readonly CourseTarget[];
  readonly heightfield: Heightfield;
  readonly launchPad: LaunchPad;
  /** Seed of the procedural generator; 0 for authored terrain. */
  readonly seed: number;
  /** 'authored' = Blender height map (terrain-authoring.md); 'procedural' = generator fallback. */
  readonly source: 'authored' | 'procedural';
  /** Erosion surface masks (terrain-erosion.md); null when the asset has none or they failed to load. */
  readonly masks: TerrainMasks | null;
}

/** Builds the Stage 1 sandbox island. Spec: docs/specs/environment-sandbox.md */
export function createSandboxWorld(
  config: EnvironmentConfig = ENVIRONMENT_CONFIG,
  seed: number = config.seed,
): SandboxWorld {
  const heightfield = generateHeightfield(config, seed);
  const pad = config.launchPad;
  return {
    seed,
    source: 'procedural',
    heightfield,
    masks: null,
    seaLevel: config.seaLevelM,
    halfExtent: config.halfExtentM,
    launchPad: { x: pad.centerX, z: pad.centerZ, heightM: pad.heightM, flatRadiusM: pad.flatRadiusM },
    groundHeightAt: (x, z) => sampleHeightBilinear(heightfield, x, z),
  };
}

/** World from a Blender-authored height map. Spec: docs/specs/terrain-authoring.md §2 */
export function createWorldFromHeightmap(
  meta: HeightmapMeta,
  heightfield: Heightfield,
  masks: TerrainMasks | null = null,
): SandboxWorld {
  return {
    seed: 0,
    source: 'authored',
    heightfield,
    masks,
    seaLevel: meta.seaLevelM,
    halfExtent: meta.halfExtentM,
    launchPad: { ...meta.launchPad },
    groundHeightAt: (x, z) => sampleHeightBilinear(heightfield, x, z),
  };
}
