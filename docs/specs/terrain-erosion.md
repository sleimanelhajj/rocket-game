# Terrain Erosion (realistic valleys + surface masks)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [terrain-authoring](terrain-authoring.md), [terrain-material](terrain-material.md), [environment-sandbox](environment-sandbox.md) |
| Owner files | `src/sim/world/terrain-erosion.ts`, `src/sim/world/terrain-erosion.test.ts`, `src/sim/world/terrain-masks.ts`, `src/sim/world/terrain-masks.test.ts`, `src/config/terrain-erosion.ts`, `scripts/erode-terrain.ts`, `assets-src/terrain/island-01.base.{json,u16}`, `public/assets/terrain/island-01.masks.u8`, mask use in `src/render/environment/terrain-layers.ts` + `terrain-smooth-geometry.ts`, loading in `src/game/load-terrain.ts` |

## 1. Purpose
The Blender island is built from noise, so its slopes are smooth and "blobby". Real mountains are carved by water:
branching gullies, sharp ridges between them, scree at the foot of cliffs and flat sediment on valley floors.
This step runs an **erosion simulation on the exported height map** and also writes **surface masks**
(where water flows, where material settled) that the terrain material uses to place rock, gravel and grass.
It is the biggest single step towards a flight-sim look, and it is reusable for every future map.

## 2. Pipeline

```
Blender ──export_heightmap.py──► assets-src/terrain/island-01.base.{json,u16}   (un-eroded shape, source)
                                              │
                 npm run terrain:erode  (scripts/erode-terrain.ts → erodeTerrain, pure + tested)
                                              │
              public/assets/terrain/island-01.{json,u16}  +  island-01.masks.u8   (shipped)
```

1. The Blender exporter writes the **base** (un-eroded) height map into `assets-src/terrain/`.
2. `npm run terrain:erode` reads the base, runs `erodeTerrain`, and writes the shipped height map and masks.
   Deterministic: same base + same parameters → byte-identical output.
3. The game loads the height map as before, plus the masks if the metadata declares them. Missing or invalid masks
   only disable mask shading (warning); they never trigger the procedural fallback.
4. Hand-sculpting in Blender still works: sculpt, export, then re-run `terrain:erode`.

## 3. Algorithm (`erodeTerrain`, `src/sim/world/terrain-erosion.ts`)
Grid: `verticesPerSide²` heights, row-major by game z, `cellSizeM` apart. "Sea" = height ≤ `seaLevelM`.
**Outlets** = sea cells, the map border and the protected core (rule 6): never changed, water drains into them.
Repeated for `iterations`:

1. **Depression filling** (priority flood, Barnes 2014, with a tiny `fillEpsilonM` slope) on a **copy** of the heights:
   the filled copy is only the routing surface, so pits stay in the terrain and water flowing over their rims cuts
   them open over the iterations (real rivers breach basins instead of filling them). The heap's pop order is
   ascending filled height = the processing order for the next steps (no extra sort).
2. **Flow routing (stochastic D8):** each land cell drains to one lower neighbour (8 neighbours, diagonal distance
   `cellSizeM·√2`) picked at random with probability ∝ slope (seeded PRNG, seed + iteration → deterministic).
   Plain steepest-descent D8 leaves straight 45°/90° grid streaks; the random choice averages them out.
3. **Flow accumulation:** in descending order, each cell passes its drainage area (own `cellSizeM²` + everything
   upstream) to its receiver. `A` = drainage area in m².
4. **Stream-power incision** (implicit, Braun & Willett 2013), in ascending order:
   `h ← (h + F·h_r) / (1 + F)`, `F = streamK · A^areaExponent / distance`. Big rivers cut deep, ridges barely
   change, so peaks keep their height. Land never goes below `seaLevelM + minLandM` (the coast doesn't flood).
5. **Thermal weathering (talus):** `thermalPasses` passes; wherever a drop exceeds `talusSlope · distance`,
   `thermalRate · ½` of the largest excess slides down, shared among all over-steep lower neighbours in proportion to
   their excess. Jacobi update (every cell reads the same snapshot) so there is no sweep-direction bias. The net
   gain per cell is deposit (scree). Material sliding into an outlet is carried away.
6. **Protected area:** a weight `w` = 1 inside `protect.radiusM`, smoothly 0 by `radiusM + blendM` (launch pad).
   The `w = 1` core is an outlet (exact original heights, never filled around: a pad in a bowl is not walled in);
   `F` and thermal transfer in the blend ring are scaled by `1 − w`.
7. **Finish:** one real depression fill (raised cells = lake infill deposit) so every land cell drains, then
   steepest-descent routing for slopes and **multiple-flow-direction** drainage area (Freeman 1991, slope^1.1) for
   a smooth flow mask.

**Masks** (per vertex, 0–1, stored as bytes):
- `flow = clamp(log(A / cellArea) / log(flowFullAreaM2 / cellArea), 0, 1)` — streams, gullies, river lines.
- `deposit = clamp(max(depositedM / depositFullM, alluvial), 0, 1)` where `depositedM` = lake infill + scree, and
  `alluvial = smoothstep(alluvialFlowMin, 1, flow) · (1 − smoothstep(alluvialSlopeFlat, alluvialSlopeSteep, slope))`
  (wide, flat valley floors where rivers drop gravel).
Outlets: both 0. Then `maskBlurPasses` soft-dilation passes over land: `m = max(m, 3×3 average)` — narrow channels
keep full strength and gain a soft edge, flat-floor speckle is filled in.

## 4. Parameters (island 01)
| Name | Value | Unit | Notes |
|---|---|---|---|
| iterations | 60 | — | |
| streamK | 0.006 | m^(1−2m) per iteration | erodibility × time step |
| areaExponent | 0.5 | — | `m` in the stream-power law |
| talusSlope | 1.0 | — | tan(45°) angle of repose (0.85 flattened slopes into planes) |
| thermalPasses / thermalRate | 1 / 0.5 | — | per iteration |
| minLandM | 1 | m | land floor above sea level |
| fillEpsilonM | 0.001 | m | per cell, depression filling |
| flowFullAreaM2 | 2 000 000 | m² | flow mask = 1 at a 2 km² catchment |
| depositFullM | 3 | m | deposit mask = 1 at 3 m of sediment |
| alluvialFlowMin | 0.55 | — | |
| alluvialSlopeFlat / alluvialSlopeSteep | 0.03 / 0.12 | — | slope = rise / run |
| maskBlurPasses | 2 | — | soft dilation |
| routing seed | 0x5eed + iteration | — | code constant |
| protect | launch pad, radius flatRadiusM + 10, blend 220 | m | |

## 5. Mask file format
Metadata gains an optional field (version stays 1):
`"masks": { "format": "u8x2", "channels": ["flow", "deposit"], "file": "island-01.masks.u8" }`.
`island-01.masks.u8` = `verticesPerSide²` pairs of bytes `[flow, deposit]`, value = byte / 255, same vertex order as
the heights. Validation: format `u8x2`, channel list exactly `["flow", "deposit"]`, byte length `verticesPerSide²·2`.

## 6. How the masks are used (terrain material)
`terrainLayerWeights(h, normalY, jitter, cfg, surface?)` takes optional `{ flow, deposit }`
(config `TERRAIN_MATERIAL_CONFIG.erosion`):
- **Gully rock:** on slopes steeper than `gullySlopeMin`, rock weight is raised by `flow · gullyRock` (water strips soil
  in steep channels — the dendritic rock lines you see on real mountains).
- **Riverbed gravel:** sand weight (the sand texture reads as gravel/silt from the air) is raised by
  `smoothstep(riverbedFlowMin, 1, flow) · deposit · riverbedSand`, never above sea-level sand rules' maximum of 1.
- **Scree:** rock weight raised by `deposit · screeRock` where slope is above `screeSlopeMin` (talus aprons).
- Snow is not changed. Without `surface` the result is identical to before (fallback / procedural island).
The weights are baked into the `splat` vertex attribute as before — no extra shader cost.

| Name | Value | Notes |
|---|---|---|
| gullyRock | 0.6 | |
| gullySlopeMin | 0.08 | 1 − normalY |
| riverbedSand | 0.7 | |
| riverbedFlowMin | 0.6 | |
| screeRock | 0.5 | |
| screeSlopeMin | 0.12 | 1 − normalY |

## 7. Interfaces
- `npm run terrain:erode [map]` → runs `scripts/erode-terrain.ts` (Node type stripping; ≈11 s for island 01).
- `erodeTerrain(grid, params) → { heights, flow, deposit }` (pure, `src/sim/world/terrain-erosion.ts`).
- `TerrainMasks = { verticesPerSide, flow: Float32Array, deposit: Float32Array }`;
  `parseTerrainMasks(meta, buffer)`, `encodeTerrainMasks(masks)`, `maskAtVertex(masks, i, j)` (`terrain-masks.ts`).
- `SandboxWorld.masks: TerrainMasks | null`.
- `buildSmoothTerrainGeometryData(hf, { …, masks? })`.

## 8. Out of scope (this step)
Sediment transport with re-deposition along rivers (alluvial fans come from the derived mask), rivers/lakes water
surfaces, new ground textures (separate download), using the masks for tree placement.

## 9. Acceptance criteria
- [x] `erodeTerrain` unit tests: deterministic; sea and border unchanged; protected area unchanged; every land cell
      drains to the sea after erosion; a valley incises more than its ridges; slopes over talus are relaxed;
      flow is highest along a valley axis; masks within [0, 1]
- [x] Mask parser: valid file → masks; rejects wrong format/channels/length; round trip
- [x] Loader: masks loaded when declared; a missing mask file keeps the authored world with `masks = null`
- [x] Layer weights: no surface → unchanged; gully on a slope → more rock; riverbed → more sand; still sum to 1
- [x] Shipped island: masks present; eroded (mean |Δh| on land vs base > 1 m, deepest incision > 15 m); peaks still
      > 550 m; channels (flow > 0.5) cover 1–15 % of land; pad flat; hands-off Tomahawk launch still clears terrain
- [x] Visible in the game: gullies and rock channels on the northern range, gravel along the gorge floor

## 10. Result (island 01)
Mean |Δh| on land 4.8 m, deepest cut 236 m (coastal cliffs + main gullies), max height 770 m (was 775), eroding
takes ≈11 s. Verified in the game: branching gullies and sharp spurs on the northern range with rock in the
channels, gravel riverbed winding down the gorge, pad flat and not walled in. The launch acceptance test still passes.

## Changelog
- 2026-12-12 — created (user chose erosion as the next realism step)
- 2026-12-12 — implemented. Tuning after visual checks: stochastic D8 + Jacobi talus (removed grid streaks), routing on a
  filled copy (basins breach instead of filling flat), protected core as outlet (pad was walled in), soft-dilation
  mask blur, talus 0.85 → 1.0. Blender base gorge floor now slopes 40 → 2 m with a V cross-section (was flat 6 m:
  no river could form and it sat in the beach-sand band) — see [terrain-authoring](terrain-authoring.md).
