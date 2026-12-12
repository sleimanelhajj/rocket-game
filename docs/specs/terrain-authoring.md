# Terrain Authoring (Blender → Height Map → Game)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [environment-sandbox](environment-sandbox.md), [asset-pipeline](asset-pipeline.md), [renderer](renderer.md), [terrain-erosion](terrain-erosion.md) |
| Owner files | `assets-src/blender/build_terrain_island_01.py`, `assets-src/blender/export_heightmap.py`, `assets-src/island-01.blend`, `assets-src/terrain/island-01.base.{json,u16}`, `public/assets/terrain/island-01.json`, `public/assets/terrain/island-01.u16`, `src/sim/world/heightmap-asset.ts`, `src/sim/world/heightmap-asset.test.ts`, `src/game/load-terrain.ts`, `src/game/island-01.asset.test.ts` |

## 1. Purpose
The island's **shape is designed in Blender** (user decision 2026-12-09) and exported as a **height map**.
The game uses that one height map for **both** the rendered terrain and collision, so what you see is what you hit.
Code then **refines the look** (materials, detail, water, sky, props) without changing the shape.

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
3. **Load** — at game start `loadTerrainAsset(url)` fetches both files; `parseHeightmapAsset(meta, buffer)` (pure, tested) returns a `Heightfield`.
4. **Fallback** — if loading fails, the procedural generator (`generateHeightfield`) is used so the game still starts.

## 3. Coordinate mapping
| | Blender | Game (three.js) |
|---|---|---|
| Up | +Z | +Y |
| East | +X | +X |
| North | +Y | −Z |
| Grid vertex (i, j) | (x = −H + i·c, y = +H − j·c) | (x = −H + i·c, z = −H + j·c) |

`H` = halfExtentM, `c` = cellSizeM. Heights are stored row-major by game z: `heights[j·verticesPerSide + i]`.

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
| cellsPerSide | 1000 | cells | 10 m cells, 1001² = 1 002 001 samples (≈1.9 MB). Collision is bilinear on this grid; small-scale look comes from detail normals (render only) |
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

## 9. Code refinement roadmap (next)
1. Terrain material: texture splatting (grass/rock/sand/snow by height + slope, CC0 textures), triplanar on cliffs.
2. Render-only micro detail (detail normal maps) — never changes collision. **Done** → [terrain-material](terrain-material.md) §2.8
3. Ocean shader: waves, shore foam, depth colour. **Done** → [ocean](ocean.md)
4. Atmosphere: physical sky, aerial perspective haze. **Done** → [atmosphere](atmosphere.md)
5. Scatter: instanced trees/rocks from Blender, placed from slope/height masks. **Done** → [scatter](scatter.md)

## Changelog
- 2026-12-09 — created: Blender-authored island + u16 height map + loader with procedural fallback
- 2026-12-09 — Island 01 built in Blender and exported (160 801 samples, −40…312 m, 314 KB). Fixed first-build bugs: inverted coast band in the north (cliff formula made r_in > r_out) and gorge carving below sea level (floor now clamped to 6 m). Verified loading in the game (no fallback).
- 2026-12-11 — §9 step 1 (texture splatting + triplanar rock + smooth normals) done → [terrain-material](terrain-material.md)
- 2026-12-11 — §9 steps 2–5 done: detail normals, ocean, aerial haze + sun colour, tree/rock scatter
- 2026-12-12 — v2: map enlarged to 10 km (1000 × 10 m cells) for real-scale missiles; new island layout (§5) with 550–780 m northern range, western massif, river valley, west bay, islets; launch pad moved to (0, +2600)
- 2026-12-12 — erosion step added after export ([terrain-erosion](terrain-erosion.md)): exporter now writes the base to `assets-src/terrain/`, `npm run terrain:erode` writes the shipped files + masks. Gorge floor slopes 40 → 2 m with a V cross-section (was flat 6 m). Island rebuilt headless in Blender 5.3 and re-exported.
