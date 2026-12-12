# Terrain LOD (chunked level of detail)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [terrain-authoring](terrain-authoring.md), [terrain-material](terrain-material.md), [graphics-settings](graphics-settings.md) |
| Owner files | `src/config/terrain-lod.ts`, `src/render/environment/terrain-lod.ts`, `src/render/environment/terrain-lod.test.ts`, `src/render/environment/terrain-lod-mesh.ts`, region/skirt options in `terrain-smooth-geometry.ts` and `terrain-geometry.ts` |

## 1. Purpose
The island is 10 km × 10 km at 10 m cells (1000² cells). One mesh at a fixed stride is either far too heavy
(2 M triangles at 10 m) or far too coarse near the camera (25–200 m cells). The terrain is drawn as square
chunks, each at its own resolution chosen from its distance to the focus point, so the ground near the
missile keeps the full 10 m grid while the whole island stays in view.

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
   The first frame after a quality change builds every chunk at once.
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
8. **Horizontal scale.** [Distance Run](environment-sandbox.md#23-distance-run-extent) scales the
   terrain group on XZ. Use scaled horizontal bounds and cell size for LOD selection, retaining the
   original heights, chunks, stride cache and frame budgets. Scale 1 preserves the original results.

## 3. Parameters (`src/config/terrain-lod.ts`)
| Name | Value | Notes |
|---|---|---|
| chunkCells | 50 | 500 m chunks |
| strides | 1, 2, 5, 10, 25, 50 | cells per quad side |
| skipBelowSeaM | 2 | chunks entirely deeper than this are not drawn |
| skirtMarginM | 2 | m |
| hysteresis | 0.15 | ± distance band |
| maxRebuildsPerFrame | 6 | |
| low: finestStride / errorRatio | 2 / 0.05 | 20 m near; vertex colours |
| medium | 1 / 0.03 | 10 m out to ≈ 670 m |
| high | 1 / 0.02 | 10 m out to ≈ 1 km |
| ultra | 1 / 0.012 | 10 m out to ≈ 1.7 km |

## 4. Interfaces
- `buildTerrainChunks(hf, cfg, seaLevelM): TerrainChunk[]`, `distanceToChunk(chunk, x, y, z, scaleXZ = 1)`,
  `chooseLodStride(d, cellSizeM, cfg.strides, level, current?, hysteresis)` (pure, `terrain-lod.ts`).
- `createTerrainLod(hf, build, material): { group, update(focus), setLook(build, material), triangleCount(), dispose() }` (`terrain-lod-mesh.ts`).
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

## Changelog
- 2026-12-12 — Applied the active scale to chunk bounds and cell size. Tests cover the scaled distance and reuse of existing chunk geometry.
- 2026-12-12 — Specified scaled XZ chunk bounds and stride selection on the shared island.
- 2026-12-12: created for the 10 km map (terrain-authoring v2).
