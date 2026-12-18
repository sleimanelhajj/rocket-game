# City gardens

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [City sites](city-sites.md), [Civilian scenery](civilian-scenery.md) |
| Owner files | `src/render/environment/city-gardens.ts`, `src/render/environment/city-gardens.test.ts`, vegetation accessor in `src/render/environment/civilian-scenery.ts` |

## Layout and rendering

Use empty building lots in the near city group for pocket parks. Vary the greens, footpath positions and tree clusters. Leave the plaza, streets, sidewalks and occupied lots clear. Keep the southern approaches to the objectives open with low lawns. Apply [saved tree falls](civilian-scenery.md#fallen-trees) when planting, including after delayed model delivery. They add no gameplay contact or rewards.

Use a single vertex-coloured mesh for lawns and paths. Borrow at most two species from the existing island library, batch by part, and limit planting to 96 trees per district. Retain lawns if vegetation is unavailable. On disposal, detach and release the local surface and batches while preserving the island's shared geometry and materials.

## Test plan

Check all districts against the authored targets, building lots, roads and walker paths. Check the rendering budget, impact and reset, cleanup and late model delivery. Run `node node_modules/vitest/vitest.mjs run src/render/environment/city-gardens.test.ts` before and after implementation.

## Changelog

- Extended the park grid to all 256 lots in each of eleven districts. Applied approach protection to the five objective districts and retained the per-city tree cap. Verified all eleven park layouts against street, sidewalk and footprint checks.

- Verified that a park loaded after a saved strike places its affected trees on the ground. Clearing the history restores their original poses.

- Planned the expansion to eleven cities on eight by eight blocks. Keep the original lots, save keys and open approaches, add destructible 124 m and 180 m landmarks, extend the street surfaces and gardens, and fit the new skyline in workshop previews.

- Planned planted lots, approach clearances and resource ownership.
- Implemented 34 × 26 m lawns with offset gravel walks and borrowed broadleaf crowns. Kept trees at least half an objective width plus 10 m from each approach. Verified ten objectives across five districts, tree fall and restoration, resource cleanup and previews in Chrome touch emulation.
