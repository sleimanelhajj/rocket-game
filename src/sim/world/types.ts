/**
 * Read-only world queries the simulation needs. Implemented by src/sim/world (heightfield).
 * Spec: docs/specs/environment-sandbox.md
 */
export interface WorldQuery {
  /** Terrain surface height (m, world Y) at world x/z. Outside the map returns the map's edge/floor height. */
  groundHeightAt(x: number, z: number): number;
  /** Water surface height (m, world Y). Constant in Stage 1. */
  readonly seaLevel: number;
  /** Playable area half-extent in meters (square, centered at origin). */
  readonly halfExtent: number;
}
