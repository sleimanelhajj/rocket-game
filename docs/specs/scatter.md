# Scatter (trees and rocks)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [vegetation](vegetation.md), [terrain-material](terrain-material.md), [island-environment](island-environment.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/sim/world/heightfield.ts`, `src/config/scatter.ts`, `src/render/environment/scatter-placement.ts`, `src/render/environment/scatter-placement.test.ts`, `src/render/environment/scatter.ts`, `src/render/environment/scatter.test.ts`, `src/render/environment/vegetation-lod.ts` (models from [vegetation](vegetation.md)), `src/sim/world/target-course.ts` |

## 1. Purpose
Give the island scale and life: conifers and broadleaf trees on the meadows, boulders on rocky ground.
Placement is deterministic (same island → same forest), computed by a pure tested function. Visual only —
no collision in Stage 1 (the missile flies through trees).

## 2. Behaviour
1. **Models** (v2): the shared vegetation GLB `public/assets/models/vegetation-01.glb` ([vegetation](vegetation.md) §2): `Tree_Pine`, `Tree_Broadleaf` (real-size Blender trees) with stand-ins `Tree_Pine_Far` / `Tree_Broadleaf_Far`, and `Rock_A`. Kinds name their `node` and optional `farNode`. (v1 `scatter-01.glb` / `build_scatter_01.py` are no longer loaded.)
2. **Placement** (`scatterPlacements(hf, opts)`, pure): for each kind, a jittered grid of `spacingM` cells over the map; per cell a deterministic hash gives a candidate point, yaw, scale and an acceptance roll.
   A candidate is kept when all hold:
   - height above sea in `[minHeightM, maxHeightM]`, slope (1 − normalY) ≤ `maxSlope`.
     Evaluate both height and slope with the [grid's interpolation](terrain-authoring.md#31-height-sampling),
     bilinear in Play and triangle-based in Distance Run. Keep Play's centred differences.
     In Distance Run sample the face normal directly, including right beside a ridge,
     to avoid blending the two sides or making four additional height queries.
   - distance to the launch pad centre ≥ `flatRadiusM + padClearanceM`;
   - roll < `density · tierDensity · w · clump`, where `w` is the terrain-material weight of the kind's layer (`grass` or `rock`) at that point (`terrainLayerWeights`, jitter 0) and `clump = smoothstep(clumpLow, clumpHigh, noise01(x/λ, z/λ))` (seeded `createNoise2D`; λ = `clumpWavelengthM`, 0 = no clumping) so trees grow in groves with clearings.
   Output per instance: kind, x, y (ground height − `sinkM`·scale), z, yaw, scale. Same input → identical output.
3. **Rendering**. At each refill, group full-detail tree instances by a 4 × 4 grid centred on the focus, spanning the detail diameter in X/Z. Each nonempty cell draws once per model primitive at most. Stand-ins and rocks each keep a single batch per primitive. Recompute instance bounding spheres after refills, padding by the maximum wind displacement (1.35 × tree amplitude + flutter, 0.5125 m). Three.js culls each batch independently in the main and shadow cameras. Retain per-instance colour jitter (± `colorJitter` brightness). Shadows cast only where `SCATTER_LEVELS[vegetation].castShadows`. All receive shadows.
4. **Quality** follows the player's `graphics.vegetation` option: `off` (low preset) → no scatter at all (the model is not even loaded); other levels are density multipliers. Changing any other graphics option does not rebuild the scatter.
5. Loaded asynchronously by the environment; the game starts without it and it pops in when ready. Load failure → warning, no scatter.
6. Medium and above split selected trees between two Blender designs per species and their matching cards ([vegetation](vegetation.md) §3.6). The density, maximum count and placement remain shared. Both designs use the existing 4 × 4 culling grid per primitive. On High and Ultra, enable shadow casting for scatter when the renderer's shadow map is active.
7. **Settled focus.** Remember the last fully covered horizontal position separately from the copied
   3D refill position. When the same X/Z recurs within the refill threshold, reuse the existing selection.
   Any horizontal motion checks the tile frontier. Keep processing four missing tiles per frame after
   travel, including while stopped, until all requested tiles exist. First fill and the inner radius
   retain immediate placement. Check eviction only when the cache exceeds 1.5 times the requested tiles.
   Compare squared XZ distances for thinning and sorting. Preserve the fade threshold, excluded
   far boundary, nearest-first selection when capped, stable ties and source order below budget.
   Rebuilds invalidate both positions. Never retain caller-owned positions for distance comparisons.
8. **Altitude.** Keep the original horizontal selection up to the highest possible placement
   (sea level plus the maximum kind height, currently 640 m). Keep this shared ceiling
   even for a subset of the standard models so species stay aligned. Above it, add the
   squared excess height to squared horizontal distance for thinning and the far cutoff.
   Limit the tile search to the horizontal slice of that sphere. At or above the top of the
   sphere hide the group and report zero instances. Do no tile searches, placement, sorting,
   mesh refills or terrain sampling in this state, even while travelling or changing quality.
   Keep reusable tiles and buffers. On descent, restore the group at the current focus with
   at most four new tiles per update, including the inner radius until the full horizontal
   footprint recovers. A small completed slice just inside the cutoff does not lift this cap.
   Preserve that budget across a sudden jump to an uncached meadow.

## 3. Parameters
Mirrored in `src/config/scatter.ts`.

| Kind | layer | spacingM | density | height m | maxSlope | scale | sinkM |
|---|---|---|---|---|---|---|---|
| pine | grass | 9 | 0.45 | 6 – 440 | 0.22 | 0.85 – 1.25 (of 16 m) | 0.3 |
| broadleaf | grass | 12 | 0.3 | 4 – 260 | 0.16 | 0.85 – 1.2 (of 12 m) | 0.3 |
| rock | rock | 14 | 0.35 | 3 – 640 | 0.6 | 0.6 – 2.2 | 0.4 |

clumpWavelengthM: pine 260 · broadleaf 170 · rock 0 (uniform).

| Name | Value | Notes |
|---|---|---|
| padClearanceM | 25 | m beyond the pad's flat radius |
| colorJitter | 0.12 | brightness ± |
| density by vegetation off / low / medium / high / ultra | 0 / 0.35 / 0.6 / 1 / 1.5 | presets map to off, medium, high, ultra |
| castShadows | high and ultra | all active batches |
| maxInstances across all kinds | 0 / 2000 / 3500 / 5500 / 8000 | nearest retained by horizontal distance |
| refreshMoveM | 40 m | 3D focus displacement since last refill |
| clumpSeed / clumpLow / clumpHigh | 7331 / 0.42 / 0.62 | |

## 4. Interfaces
- `ScatterLayer.setWorld(world, focus)` discards the old world’s tile placements and reuses existing
  models and instance buffers. Refill near the new focus with the usual tile budget.
- `scatterPlacements(hf, { seaLevelM, launchPad, kinds, padClearanceM, tierDensity, layers, clump }) → ScatterInstance[]` (pure, `src/render/environment/scatter-placement.ts`).
- `createScatterLayer(world, focus, loadModels) → { group, setQuality(g), update(focus), dispose() }` (`src/render/environment/scatter.ts`); `loadModels` is the shared vegetation loader (`vegetation-models.ts`), disposed by the environment.

## 5. Rendering / Assets
See [vegetation](vegetation.md) §2 for models. Density falls by (nearM / d)² between the near and far radii using §2.8. Within that selection, tree detail uses 3D distance to the focus. The far cards cost 12 triangles per tree.

## 6. Out of scope
Collision with trees, octahedral impostors, buildings. (Wind, stand-ins and ground cover moved into [vegetation](vegetation.md).)

## 7. Acceptance criteria
- [x] Verify progressive thinning, idle high flight, world and quality changes, and budgeted descent.
- [x] Check stationary reuse, vertical changes, mutable focus and continuing work after a teleport.
- [x] Both designs share one placement budget and switch to their own cards. High scatter casts shadows, Medium does not (`scatter.test.ts`).
- [x] Near-tree batches have conservative updated bounds, at most 16 batches per primitive, no lost instances on climb/descent (`scatter.test.ts`).
- [x] Deterministic; nothing inside the pad clearance, under water, above max slope (tests)
- [x] Trees only where grass weight > 0, rocks only where rock weight > 0 (tests)
- [x] Tier density 0 → no instances; high stays within the instance budget (tests)
- [x] Browser (medium/high): forests on the meadows, boulders on the slopes; low: none

## 8. CPU measurements for scatter and ground cover

Node 24.22.3 on Windows, Island 01 heightfield and masks, Three.js instanced meshes using the
vegetation GLB's primitive counts and position bounds. Median of five elapsed-time averages
after one warm-up run and 120 pad updates before each pass. Times include both layer updates
and instance counts. They exclude rendering, model loading and GPU work.

| View | High before → after (µs/update) | Ultra before → after (µs/update) |
|---|---|---|
| Stationary pad | 45.682 → 0.081 | 73.177 → 0.203 |
| Moving | 223.769 → 153.004 | 419.751 → 257.521 |

Pad uses 2,000 updates at (0, 17, 2600). Moving uses 300 updates at
(0.25i, 17 + 35 sin(πi / 300), 2600 − 0.55i), i from 0 to 299. All count checksums matched.
In a separate replay, the SHA-256 digest of each tier's mesh counts, active transforms and tints
matched the original implementation. Timing varies with CPU load and cache state.

### 8.1 High flight and descent

The Distance Run replay used Island 01 with its erosion masks, relief and 20× scale,
Node 24.22.3 on Windows, and the vegetation GLB’s primitive counts and position bounds.
After 100 pad updates, move from (0, 5000, 52000) by −20 m in Z per update for 420 frames.
The table reports median CPU time for updating scatter, ground cover, pebbles and counting
active plants and rocks over three passes after one warm-up. Graphics submission and GPU
time are excluded. The small post-change values are close to loop overhead.

| Preset | Before (µs/update) | After (µs/update) | Summed scatter instances over 420 frames, before → after |
|---|---|---|---|
| High | 744.563 | 0.129 | 1,831,646 → 0 |
| Ultra | 2,097.532 | 0.103 | 3,190,445 → 0 |

Descend linearly over 300 steps to 5 m above ground at (0, 43600), then wait 100 frames.
Before and after, the pad had identical transforms and tints. On return, High settled at
4,478 scatter and 11,081 cover instances, Ultra at 8,000 and 22,608. Unique transforms
and tints matched in both replays. On Ultra, the 40 m refresh interval fell on a different
frame during descent, leaving 27 additional trees in their stand-in levels at the detail
boundary. No placements were lost.

## Reuse unchanged tree and rock batches

**Status** Implemented and tested · Owner files `src/render/environment/{scatter,scatter.test}.ts`.

After applying visibility, LOD and caster selection, reuse only batches with identical ordered root references and visible meshes. Skip transform, colour, bounds and upload work for those batches. Keep impact animation and restoration authoritative. Hidden, replaced or re-ordered batches must repopulate, including when returning from altitude or changing worlds. Keep at most the latest selection per batch.

## Changelog

- 2026-12-19 — Reuse unchanged tree and rock batches.

- Applied [saved tree falls](civilian-scenery.md#fallen-trees) across near batches, stand-ins and camera refills. Verified that changing altitude after the animation preserves the fallen tree and the number of instances.

- Increase the mapped broadleaf multiplier from 2.45 to 3.3 for Medium and above, retaining the same placement grid, exclusion checks and draw limits. The northern foothills fixture now requires over 1,900 broadleaf roots at High.
- 2026-12-13 — Skip final placements inside [Distance Run sites](target-course.md), preserving the shared scatter seeds.
- 2026-12-13 — Implemented altitude thinning, idle high flight and a four-tile descent budget.
  Tested recovery after a short first slice and a sudden drop. Measured §8.1.
- 2026-12-13 — Specified altitude culling and bounded recovery above the island.
- 2026-12-13 — Matched tree and rock heights to Distance Run triangles. Compute slope directly from the three face vertices, avoiding four height samples and keeping a sharp change of slope at the crest.
- 2026-12-12 — Implemented squared XZ thinning and stable nearest selection in
  `scatter-placement.ts`. The reference test checks both capped and uncapped results on Island 01.
- 2026-12-12 — Specified squared-distance thinning during moving frames.
- 2026-12-12 — Kept loaded instance buffers on world changes. The scene test checks tree positions at the scaled pad.
- 2026-12-12 — Specified clearing cached placements when the island switches scale.
- 2026-12-12 — Implemented stationary reuse and deferred eviction checks. Tested the streaming backlog and measured §8.
- 2026-12-12 — Specified reuse of completed scatter selections after measuring update CPU time.
- 2026-12-12 — Implemented two tree designs per species and shadow casting on High. Verified the shared budget, stand-ins and tier gates.
- 2026-12-12 — Implemented cullable full-tree batches and vertical movement invalidation. GPU comparisons in [graphics settings](graphics-settings.md).
- 2026-12-11 — draft (terrain-authoring §9 step 5)
- 2026-12-11 — implemented. The first density gave 8.5k instances on Island 01 → added noise clumping (groves + clearings) and lowered tree densities to stay ≤ 4000. Tests run on the shipped island asset. Verified in the browser.
- 2026-12-11 — density/shadows now keyed by the player's `vegetation` option (`SCATTER_LEVELS`) instead of the preset tier.
- 2026-12-11 — ultra vegetation 1.5× (with tree shadows); maxInstances 6000.
- 2026-12-12: 10 km map — camera-centred 250 m tiles placed lazily (4/frame), distance thinning (near/d)² to farM, per-level near/far/maxInstances (low 200/1200/2000, medium 250/1600/3500, high 300/2000/5500, ultra 320/2500/8000); heights pine ≤440, broadleaf ≤260, rock ≤640. fps not yet re-measured.
- 2026-12-12 — v2: models from the shared `vegetation-01.glb` (real-size Blender trees), full model near / crossed-card stand-in far (`farNode`, `splitByDistance`), wind sway; scale ranges retuned; `modelUrl` removed from `ScatterConfig`.
