# Terrain LOD (chunked level of detail)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [terrain-authoring](terrain-authoring.md), [terrain-material](terrain-material.md), [graphics-settings](graphics-settings.md) |
| Owner files | `src/config/terrain-lod.ts`, `src/render/environment/terrain-lod.ts`, `src/render/environment/terrain-lod.test.ts`, `src/render/environment/terrain-lod-mesh.ts`, `src/render/environment/terrain-lod-mesh.test.ts`, `src/render/environment/island-environment.ts`, `src/render/environment/island-environment.test.ts`, region/skirt options in `terrain-smooth-geometry.ts` and `terrain-geometry.ts` |

## 1. Purpose
The source grid covers 10 km × 10 km at 10 m cells. The live campaign scales this to 40 km × 40 km at 40 m cells. The playable mission corridor occupies part of this field.
Both grids contain 1000² cells. One mesh at a fixed stride is either far too heavy
(2 M triangles at 10 m) or far too coarse near the camera (25–200 m cells). The terrain is drawn as square
chunks, each at its own resolution chosen from its distance to the focus point, so the ground near the
player keeps its native detail without drawing every distant triangle.

## 2. Behaviour
1. **Chunks.** The heightfield is cut into `chunkCells` × `chunkCells` cell chunks (50 cells = 500 m;
   20 × 20 chunks). A chunk whose highest sample is more than `skipBelowSeaM` below sea level is not drawn:
   the ocean is opaque, and the ≥ 1 km open-sea border is 206 of the 400 chunks.
2. **Levels.** A chunk is built at one stride from `strides` (1, 2, 5, 10, 25, 50 → 10 … 500 m cells; all
   divide `chunkCells`). For a 3D distance `d` from the focus point to the chunk's bounding box, the target
   cell size is `max(finestStride · cell, d · errorRatio)`; the chunk uses the largest stride whose cell
   size is ≤ the target. `finestStride` and `errorRatio` come from the player's terrain-detail option.
3. **Hysteresis.** A chunk keeps its level while that level is still valid for some distance in
   `d · (1 ± hysteresis)`, so it does not flip back and forth at a boundary.
4. **Rebuild budget.** Level changes are built lazily on the CPU, at most `maxRebuildsPerFrame` per frame,
   nearest chunks first. Each chunk keeps its current and previous geometry; older ones are disposed.
   On progressive builds a quality change immediately restores contact and streams the remaining tiles over the overview.
5. **Cracks.** Neighbours at different strides don't share edge vertices. Every chunk has a skirt: its
   edge vertices repeated `skirtM` lower, joined to the edge by outward-facing triangles. `skirtM` =
   2 × the worst edge deviation (any stride, linear interpolation vs the real samples along that edge) +
   `skirtMarginM`, so the skirt always reaches the neighbour's edge. Skirt vertices copy the normal and
   splat of their edge vertex, so the wall that fills a crack has the ground's colour.
6. **Builders.** Both the textured builder (`buildSmoothTerrainGeometryData`) and the low-tier
   vertex-colour builder (`buildTerrainGeometryData`) take an optional `region` (first cell i0, j0 and
   a cell count) and `skirtM`. Without them they build the whole grid as before. Gradient normals still
   use global grid indices, so lighting is continuous across chunk edges.
7. **Material.** One material for all chunks; it is rebuilt only when the terrain option changes.
   Every chunk casts and receives shadows.
8. **Distance Run relief.** Build meshes, normals, bounds and skirts directly from the active
   [campaign field](island-environment.md#23-distance-run-extent). Its cells are 40 m
   wide and each streamed tile spans 800 m. Every preset keeps stride 1 at contact, including Low. Low
   uses stride 1 within 1,300 m of the chunk box and keeps it through the hysteresis band.
9. **Distance Run streaming.** Cover the far corners of the active camera's view, including
   off-centre and wide views with fog disabled. Project the extreme corners to the far plane
   using the camera projection matrix. Add the camera's distance from the focus to the longest
   corner distance. Without a camera use the selected view distance times the camera far multiplier.
   Preload beyond this distance, keep a second margin before eviction and dispose evicted geometry.
   Build nearest first under the frame budget as the player moves. An interim overview
   covers the initial fill. A stationary view must finish pending work and then
   reuse its geometry. Play keeps its original levels and whole-island coverage.
10. **Ownership.** Attach only the active terrain. Keep the Play cache and at most one course
    cache. Reuse the same material on a world switch. Changing terrain quality invalidates
    both caches. Use the active field even after a texture change. Dispose both caches and
    the shared material when the scene closes.

## 3. Parameters (`src/config/terrain-lod.ts`)
| Name | Value | Notes |
|---|---|---|
| chunkCells | 50 | 500 m on the source island. The authored course uses 20-cell tiles on compatible grids. |
| strides | 1, 2, 5, 10, 25, 50 | cells per quad side |
| skipBelowSeaM | 2 | chunks entirely deeper than this are not drawn |
| skirtMarginM | 2 | m |
| hysteresis | 0.15 | ± distance band |
| maxRebuildsPerFrame | 6 | |
| distanceNearM | 1,300 | Full cell detail on Low in Distance Run |
| preloadM / evictionM | 750 / 1,500 | Beyond the far-corner radius in Distance Run |
| low: finestStride / errorRatio | 2 / 0.05 | 20 m near; vertex colours |
| medium | 1 / 0.03 | 10 m out to ≈ 670 m |
| high | 1 / 0.02 | 10 m out to ≈ 1 km |
| ultra | 1 / 0.012 | 10 m out to ≈ 1.7 km |

## 4. Interfaces
- `buildTerrainChunks(hf, cfg, seaLevelM): TerrainChunk[]`, `distanceToChunk(chunk, x, y, z)`,
  `chooseLodStride(d, cellSizeM, cfg.strides, level, current?, hysteresis)` (pure, `terrain-lod.ts`).
- `createTerrainLod(hf, seaLevelM, build, material, level, initialFocus)` owns the group,
  `setField(hf)`, `update(focus, clipRadiusM)`, `setLook(build, material, level)`,
  `triangleCount()` and `dispose()` in `terrain-lod-mesh.ts`.
- `maxHeightM` reports the higher of sea level and the active grid's highest vertex for
  [sun shadows](island-environment.md#81-long-range-sun--skylight). Cache this maximum
  from chunk bounds when preparing each field. It must include unloaded and coarse chunks
  and switch with the field before meshes are attached.
- `graphics.terrainRenderCells` / `terrainStrideFor` were removed (2026-12-12); the LOD level comes from `terrainDetail`.

## 5. Out of scope
Geomorphing (vertex blending between levels); GPU clipmaps. Popping at level changes is hidden by distance
and haze.

## 6. Acceptance criteria
- Pure tests: chunk grid covers the map and skips deep-sea chunks; stride choice grows with distance,
  respects `finestStride`, has hysteresis; region builds match the full build's vertices; skirts sit
  exactly `skirtM` below the edge and face outward.
- In the browser: no cracks at level boundaries; ground near the missile at 10 m cells on medium+.
- GPU budgets per tier (graphics-settings.md) still hold: see Changelog.
- [x] Test native relief and contact detail on Low, camera coverage, bounded streaming,
  cache eviction, quality changes, mode changes and final disposal.
- [x] Test maximum height across world switches and after mesh eviction.

### Settlement contact

Use the native grid on visible chunks carrying streets, foundations or graded roads, even beyond 1,300 m on Low. Mark them once during course preparation. Preserve the existing streaming distance, build budget and eviction. Other terrain keeps distance-based detail. Owners include `src/sim/world/{distance-world,heightfield,settled-terrain}.ts`.

## Campaign draw calls

**Status** Implemented and tested · Owner files `src/render/environment/{terrain-lod-mesh,terrain-overview,terrain-progressive.test}.ts`.

The first Low flight submitted roughly 130 terrain meshes per frame in a WebGPU trace. On the streamed campaign use 20 × 20 cell tiles where the field divides evenly, retaining the original 10-cell fallback and strides 1, 2, 5 and 10. Preserve the terrain grid, normal and mask coordinates, contact resolution, road tags, skirts, crater edits, budgets and eviction. Keep the interim overview aligned with whole tiles, including at map edges. Hide the overview when its last visible cell is covered, then restore it if needed. Measure the settled draw count and shared CPU profile on the same route.

## Changelog

- 2026-12-19 — Specified fewer campaign terrain submissions and suppression of empty overview draws.

- 2026-12-19 — Kept native terrain detail on visible road and settlement chunks. Tested a distant Low road tile beside coarse neighbours. The contact mask covers fewer than 2.5% of the course grid vertices.
- 2026-12-13 — Cached the maximum of the existing chunk bounds. The height test retained
  an 813 m peak after evicting every mesh and restored sea level on an underwater grid.
- 2026-12-13 — Specified a cached terrain and sea ceiling for high-altitude shadow updates.
- 2026-12-13 — Implemented and tested native terrain meshes, near-field detail and streaming.
  All 14 tests across terrain LOD, terrain mesh and island environment passed. A synthetic
  100-chunk course needed four chunks at the origin at 3,600 m range and zero beyond the
  eviction range at altitude. The Low test retained a peak on an odd grid index. See
  [graphics measurements](graphics-settings.md) for timings.
- 2026-12-13 — Specified native Distance Run terrain and bounded mesh streaming.
- 2026-12-12 — Applied the active scale to chunk bounds and cell size. Tests cover the scaled distance and reuse of existing chunk geometry.
- 2026-12-12 — Specified scaled XZ chunk bounds and stride selection on the shared island.
- 2026-12-12: created for the 10 km map (terrain-authoring v2).
