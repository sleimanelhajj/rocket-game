# Terrain Authoring (Blender → Height Map → Game)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [island-environment](island-environment.md), [asset-pipeline](asset-pipeline.md), [renderer](renderer.md), [terrain-erosion](terrain-erosion.md) |
| Owner files | `src/sim/world/heightfield.ts`, `src/sim/world/heightfield.test.ts`, `src/sim/world/index.ts`, `assets-src/blender/build_terrain_island_01.py`, `assets-src/blender/export_heightmap.py`, `assets-src/island-01.blend`, `assets-src/terrain/island-01.base.{json,u16}`, `public/assets/terrain/island-01.json`, `public/assets/terrain/island-01.u16`, `src/sim/world/heightmap-asset.ts`, `src/sim/world/heightmap-asset.test.ts`, `src/game/load-terrain.ts`, `src/game/island-01.asset.test.ts`, `src/game/load-distance-world.ts`, `src/game/load-distance-world.test.ts`, `src/game/distance-relief.worker.ts`, `src/sim/world/distance-relief.ts`, `src/sim/world/distance-world.ts` |

## 1. Purpose
The island's **shape is designed in Blender** (user decision 2026-12-09) and exported as a **height map**.
The game uses that one height map for **both** the rendered terrain and collision, so what you see is what you hit.
Island 01 uses the original heights. [Distance Run](island-environment.md#23-distance-run-extent)
derives a separate grid for its wider course from the same island. Both modes use their own grid
for ground queries, placements and terrain geometry.

## 2. Pipeline

```
Blender (island-01.blend)  ──export_heightmap.py──►  assets-src/terrain/island-01.base.{json,u16}
                                                          │  npm run terrain:erode (terrain-erosion.md)
                                                          ▼
                            public/assets/terrain/island-01.{json,u16} + island-01.masks.u8
                                                          │
                       src/sim/world/heightmap-asset.ts ◄─┘  parse → Heightfield
                                                          │
                     WorldQuery.groundHeightAt (collision) + terrain mesh (render)
```

1. **Build / edit** — `build_terrain_island_01.py` creates the base island in Blender (scripted, reproducible).
   The user may then **sculpt by hand** in Blender (Sculpt Mode) — the exporter doesn't care how the mesh was made.
2. **Export** — `export_heightmap.py` ray-casts straight down onto the terrain object at every grid point and writes the un-eroded **base** files to `assets-src/terrain/`.
2b. **Erode** — `npm run terrain:erode` runs the erosion simulation on the base and writes the shipped height map + surface masks ([terrain-erosion](terrain-erosion.md)).
3. **Load** — at game start `loadTerrainWorld()` fetches the metadata, heights and optional erosion masks. `parseHeightmapAsset(meta, buffer)` returns a `Heightfield`.
4. **Fallback** — if loading fails, the procedural generator (`generateHeightfield`) is used so the game still starts.

### 2.1 Background Distance Run relief
During startup, `loadDistanceWorld` runs the same pure relief generator in a one-shot module
worker while other resources load. Send a structured clone of the source grid, flow mask
when present, seed, sea level and pad. Keep Island 01's buffers usable throughout startup.
Transfer the resulting height buffer back once and reuse it directly for the Distance Run
grid. Keep both erosion masks shared between the two worlds on the main thread.

Terminate the worker and clear its timeout on completion or failure. Generate the same heights
locally if workers are unavailable, creation or messaging fails, the response is invalid,
or five seconds pass without a response. Build the world once and reuse it across mode changes.

## 3. Coordinate mapping
| | Blender | Game (three.js) |
|---|---|---|
| Up | +Z | +Y |
| East | +X | +X |
| North | +Y | −Z |
| Grid vertex (i, j) | (x = −H + i·c, y = +H − j·c) | (x = −H + i·c, z = −H + j·c) |

`H` = halfExtentM, `c` = cellSizeM. Heights are stored row-major by game z: `heights[j·verticesPerSide + i]`.

### 3.1 Height sampling

Use `sampleHeight(hf, x, z)` for placement and Distance Run contact. The grid's optional
`interpolation` is `bilinear` by default, retaining Island 01's four-corner blend. The explicit
`sampleHeightBilinear` always uses that blend. A grid marked `triangles` uses the full-resolution
mesh's diagonal from (i, j) to (i + 1, j + 1). With local cell coordinates u and v, interpolate
the two diagonal vertices and the remaining corner on the same side of the diagonal as the query.
Select (i + 1, j) when u > v, otherwise (i, j + 1). Clamp both coordinates to map bounds.
Use the same triangle weights for riverbed stones and flow masks. For slope rejection
on triangle grids, take the exact normal of the selected face using its three corners
and the cell width. Resolve ties with the same u ≤ v rule as above. Keep all queries allocation-free.


## 4. File format
**`island-01.json`** (metadata):
| Field | Type | Meaning |
|---|---|---|
| `format` | `"u16le"` | little-endian unsigned 16-bit samples |
| `version` | number | 1 |
| `verticesPerSide` | int | `cellsPerSide + 1` |
| `halfExtentM` | m | half the map size |
| `minHeightM`, `maxHeightM` | m | sample 0 ↦ min, 65535 ↦ max |
| `seaLevelM` | m | water height |
| `launchPad` | `{x, z, heightM, flatRadiusM}` | flat launch area in game coordinates |

**`island-01.u16`**: `verticesPerSide²` samples. Height = `min + (max − min) · sample / 65535` (resolution ≈ 5 mm for a 300 m range).

Validation (load rejects): wrong format/version, non-integer or < 2 `verticesPerSide`, buffer length ≠ `verticesPerSide² · 2`, `max ≤ min`.

## 5. Island 01 design brief (v2, 10 km map — sized for real missiles)
A real Tomahawk reaches ≈600 km/h during its 12 s boost and cruises at ≈880 km/h (≈4 km per 16 s), so the
2 km v1 island was left in seconds. v2 is a 10 km × 10 km map with a ≈7.5 km island and real-scale relief.
Game coordinates (x east, z south); Blender y = −z.

| Feature | Where (game x, z) | Notes |
|---|---|---|
| Launch plateau | (0, +2600), flat r = 80 m at 12 m | south coastal plain; launcher fires north (heading 180) across the whole island |
| Southern coastal plain + beaches | z > +1800 | low (10–60 m), gentle beaches into the sea |
| Northern mountain range | z ≈ −1800…−2700 | 550–780 m peaks, rocky, snow on top; cliffs onto the north coast |
| Western massif | around (−2200, −200) | ≈420 m, rugged |
| River valley / gorge | from the range (≈ 300, −1500) to the south-east coast (≈ 3300, 2900) | low-flying route; floor falls 40 m (source) → 2 m (mouth) with a 6 m V cross-section so erosion forms a river channel |
| West bay / inlet | centre (−3300, +400), r ≈ 900 m | water route into the island |
| East hills / plateau | x > +1200 | rolling grassland, 80–200 m |
| Offshore islets | (3600, +3300) ≈80 m; (−3800, −3300) ≈160 m | navigation landmarks |
| Open sea | ≥ 1 km band at every map edge | sea floor ≤ −40 m |

## 6. Parameters
| Name | Value | Unit | Notes |
|---|---|---|---|
| Map size | 10 000 × 10 000 | m | `halfExtentM` 5000 |
| cellsPerSide | 1000 | cells | 10 m cells, 1001² = 1 002 001 samples (≈1.9 MB). Island 01 collision is bilinear. Distance Run uses triangle sampling on its own grid. The small-scale look comes from detail normals (render only) |
| Ray-cast start height | 2000 | m | above any terrain |
| Missing hit | seaFloor (−40) | m | ray missed the mesh (outermost grid edges — expected) |

Render resolution is independent of the asset: the renderer draws it in chunks with distance-based LOD per
graphics tier ([terrain-lod](terrain-lod.md)).

## 7. How to edit the island (user guide)
1. Open `assets-src/island-01.blend` in Blender.
2. Select `Terrain_Island01`, switch to **Sculpt Mode**, sculpt (Grab, Draw, Smooth, Flatten…). Keep the launch plateau flat.
3. Make sure the MCP server is running, then ask Claude to "re-export the terrain" — or run in Blender's Python console:
   `P = "<repo>/assets-src/blender/"; exec(open(P + "export_heightmap.py").read())`
   Without the MCP server, headless: `blender --background assets-src/island-01.blend --python <script that execs the build + export>`.
4. Run `npm run terrain:erode` (≈11 s) — erosion is applied after export, so Blender shows the un-eroded shape.
5. Reload the game.

## 8. Acceptance criteria
- [x] Parser: valid asset → Heightfield with correct dims, cell size and decoded heights (tests)
- [x] Parser rejects bad format/version/size/range (tests)
- [x] Round trip: encode → parse within quantization error (tests)
- [x] A Tomahawk launched hands-off from the pad clears the terrain by > 30 m (after 3 s) through boost and 4 s of cruise (`island-01.asset.test.ts`)
- [x] Shipped asset (v2): 1000×10 m grid (10 km), pad flat at `launchPad.heightM` in the south, sea at every map edge with a ≥1 km open-sea band, mountains > 550 m in the north, land spans ≥ 7 km north–south (`src/game/island-01.asset.test.ts`)
- [x] Game loads the asset; procedural fallback on failure
- [x] Collision and render use the same heightfield
- [x] Verify both triangle interiors, diagonal, edges and clamping. Check the original Island 01 blend and ensure Distance Run placements and slope tests use the selected surface.
- [x] Verify identical worker heights, transferred output, intact Island 01 buffers, worker cleanup and fallback paths.

On 2026-12-13 the production worker bundle ran against Island 01 in a Node worker thread
with a Web Worker messaging adapter. Its 1,002,001 heights matched the synchronous output
byte for byte. Island 01's height and flow buffers kept their original checksums. The derived
grid's SHA-256 was `237d97d6e3ef46651f5de3c9c5ccfc5f5e4587419dc7d1a68f11aa17e03af6e9`.

## 9. Code refinement roadmap (next)
1. Terrain material: texture splatting (grass/rock/sand/snow by height + slope, CC0 textures), triplanar on cliffs.
2. Render-only micro detail (detail normal maps) — never changes collision. **Done** → [terrain-material](terrain-material.md) §2.8
3. Ocean shader: waves, shore foam, depth colour. **Done** → [ocean](ocean.md)
4. Atmosphere: physical sky, aerial perspective haze. **Done** → [atmosphere](atmosphere.md)
5. Scatter: instanced trees/rocks from Blender, placed from slope/height masks. **Done** → [scatter](scatter.md)

## Changelog
- 2026-12-13 — Moved Distance Run relief to a startup worker. Verified transferred heights and synchronous recovery from worker failures.
- 2026-12-13 — Added a shared triangle sampler for Distance Run. Verified diagonal, face, edge, clamping and original Island 01 results.
- 2026-12-09 — created: Blender-authored island + u16 height map + loader with procedural fallback
- 2026-12-09 — Island 01 built in Blender and exported (160 801 samples, −40…312 m, 314 KB). Fixed first-build bugs: inverted coast band in the north (cliff formula made r_in > r_out) and gorge carving below sea level (floor now clamped to 6 m). Verified loading in the game (no fallback).
- 2026-12-11 — §9 step 1 (texture splatting + triplanar rock + smooth normals) done → [terrain-material](terrain-material.md)
- 2026-12-11 — §9 steps 2–5 done: detail normals, ocean, aerial haze + sun colour, tree/rock scatter
- 2026-12-12 — v2: map enlarged to 10 km (1000 × 10 m cells) for real-scale missiles; new island layout (§5) with 550–780 m northern range, western massif, river valley, west bay, islets; launch pad moved to (0, +2600)
- 2026-12-12 — erosion step added after export ([terrain-erosion](terrain-erosion.md)): exporter now writes the base to `assets-src/terrain/`, `npm run terrain:erode` writes the shipped files + masks. Gorge floor slopes 40 → 2 m with a V cross-section (was flat 6 m). Island rebuilt headless in Blender 5.3 and re-exported.
