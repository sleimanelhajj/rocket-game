# Terrain Material (textured ground)

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Production uses 512 px layers and 768 px relief from local authoring atlases. Resolve the starter material before shader preparation when available.
>
> Owner files include `scripts/pack-terrain.py, src/render/environment/{terrain-material,terrain-atlas,highland-sky-range}.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [terrain-authoring](terrain-authoring.md), [island-environment](island-environment.md), [renderer](renderer.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/sim/world/heightfield.ts`, `src/render/environment/terrain-detail.ts`, `src/render/environment/terrain-detail.test.ts`, `src/render/environment/terrain-pebbles.ts`, `src/render/environment/terrain-pebbles.test.ts`, `src/render/environment/island-environment.ts`, `src/render/environment/deferred-terrain.test.ts`, `src/config/terrain-material.ts`, `src/render/environment/terrain-layers.ts`, `src/render/environment/terrain-layers.test.ts`, `src/render/environment/terrain-smooth-geometry.ts`, `src/render/environment/terrain-smooth-geometry.test.ts`, `src/render/environment/terrain-material.ts`, `src/render/environment/detail-normal.ts`, `src/render/environment/detail-normal.test.ts`, `src/render/environment/texture-stats.ts`, `src/render/environment/texture-stats.test.ts`, `src/render/environment/terrain-anti-tiling.ts`, `src/render/environment/terrain-anti-tiling.test.ts`, `public/assets/textures/terrain/*`, `assets-src/textures/`, `src/sim/world/target-course.ts` |

## Distant limestone visibility

Use the camera matrices from the vegetation update to hide the mesh before Three collects the render list. Leave a margin for impact shake and speed effects. Recheck visibility on every environment update, including replays and camera-only changes, without another transform update. Select azimuth sectors with the final render camera. WebGPU should never receive an empty draw for this range.

Before drawing the outer range, skip all sectors only when the current perspective view cannot reach the relief's elevation band. Include the whole ring mesh, camera roll, off-centre projections and camera shake. Retain the horizon sector selection and restore it on the next visible frame. An overhead view from sufficient altitude can still see the mountains. Keep the full range for unsupported or degenerate projections. The material and draw order stay unchanged. Check visibility with `src/render/environment/terrain-countryside.test.ts`.

## 1. Purpose
Replace the flat-colour ground with **real photo textures** (sand, grass, rock, snow) blended by height and slope,
so the Blender island reads as real terrain from the air. Shape and collision are untouched (refinement in code only).

## 2. Behaviour
1. **Layers:** `sand`, `grass`, `rock`, `snow`. Underwater ground uses sand, darkened with depth.
2. **Base blend weights are computed on the CPU per vertex** (pure function `terrainLayerWeights`, unit-tested) and passed to the GPU as a `vec4` vertex attribute `splat` (sand, grass, rock, snow). The shader refines the blend across mixed texels as described in §2.13.
3. **Rules** (h = height above sea, s = slope = 1 − normalY, all edges smooth):
   - sand: h below `sandMaxM`, fading out over `sandBlendM`.
   - snow: h above `snowStartM`, full by `snowFullM`; removed on slopes steeper than `snowMaxSlope` (rock shows through).
   - rock: slope from `rockSlopeStart` to `rockSlopeFull`, plus everything above `rockHeightM` that isn't snow.
   - grass: whatever remains. Weights always sum to 1.
   - A small deterministic per-vertex jitter (`edgeNoise`) breaks up straight boundaries.
4. **Normals:** smooth vertex normals from the heightfield gradient (realistic shading) instead of flat faceted faces.
5. **Texture mapping:** world-space planar UVs (x, z) / `tileSizeM`. Rock also uses **triplanar** mapping so cliffs don't smear. A second, larger-scale sample (`macroScale`) is multiplied in to hide tiling repetition; its brightness is divided by the texture's own mean luma (measured once at load on the CPU, `texture-stats.ts`, tested; 0.5 if unreadable) so it varies around 1 and never darkens the ground overall. Each layer is multiplied by a `tint`.
6. **Quality tiers**. Low and the atlas fallback use the indexed grid with smooth normals. Bake sand, meadow, stone and snow weights into linear vertex colours, preserving skirt colours and the crater channel. Sample one local 128² mipmapped monochrome tile at 12 m for grain and 157 m for warmer, drier patches. Medium and above use the full texture set when available.
7. **Fallback:** if any texture fails to load, the vertex-colour material is used and the game still starts.
8. **Detail normals (phase 2, render only — collision never changes):** each layer has a CC0 OpenGL-convention normal map sampled with the same UVs as its colour. Tangent-space normals are unpacked to [−1, 1], their XY scaled by the layer's `normalStrength`, and combined with the smooth geometric normal by a **UDN blend** in world space (pure CPU mirror `blendDetailNormal`, tested):
   planar layers: `n = normalize(N + (t.x, 0, t.y))` (texture U = +X, V = +Z); rock: triplanar UDN (Golus) with the same axis weights as its colour.
   The four layer results are mixed by the splat weights, then faded towards the plain normal with distance (`1 − smoothstep(normalFadeStartM, normalFadeEndM, d)`) to avoid shimmering. If the normal maps fail to load, the terrain renders without them.
   **Cost by `graphics.terrainDetail`** (`detailNormals`): low `off` · medium `lite` (grass + rock, top-down only: 2 samples) · high `full` (all layers, triplanar rock: 7 samples) · ultra `ultra` = full + a **micro octave** (sand/grass/rock maps at tile ÷ `microNormal.tileDivisor`, strength `microNormal.strength`, faded out by `microNormal.fadeEndM`: 3 more samples).
9. **Grass colour variation** (`grassVariation[terrainDetail]`, medium+): one 3D-noise evaluation at `grassVariationScaleM` mixes the grass towards `grassVariationTint` (drier, yellower patches). Ultra also gets smoother layer transitions for free from the 400-cell mesh (splat weights per 5 m vertex).
10. **Erosion masks** (optional, [terrain-erosion](terrain-erosion.md) §6): `terrainLayerWeights` takes `{ flow, deposit }` per vertex — rock in steep gullies and on scree, gravel (sand layer) in riverbeds; snow unchanged; no masks → identical result. Baked into `splat`, no shader cost.
11. **Anti-tiling** (medium+, `antiTiling.enabled[terrainDetail]`): each planar layer and the rock top projection take a
   second sample of the same texture with UV rotated by `rotationDeg`, scaled by `scale` and offset by `offset` tiles
   (`antiTileUv`, tested CPU mirror), blended in by `smoothstep(blendLow, blendHigh, noise01(uv / noiseTiles))`. This
   removes the visible 12 m grid on the grass. One extra texture sample + one noise per layer.

### 2.12 Coastal, cliff and riverbed detail (implemented)
- Medium and above shade only the sand contribution. Wet sand at sea level reflects 58% of dry
  diffuse light and has roughness 0.48 vs 0.95 dry. Smoothly fade wetness to zero 2 m above sea level.
- High and Ultra raise the triplanar rock side projection normal strength from 1.2 to 1.65.
  A second seamless rock texture adds weathered strata to cliff walls, with no downloads.
  Build a 256² R8 tile of warped sediment bands once per detailed material, mipmap and repeat it
  over 42 × 18 m using (x + z, y). Modulate side colour by 0.78–1.22. The top projection is unchanged.
- High and Ultra terrain with vegetation enabled reuse the Blender Rock_A mesh for riverbed stones.
  Test 12 deterministic candidates per cell near focus (65 / 100 m radius).
  Interpolate stone height and flow with the [shared triangle sampler](terrain-authoring.md#31-height-sampling).
  Test slopes on the active grid surface. Require flow ≥0.6,
  slope ≤0.08, dry land below snow and outside pad. Scale 0.04–0.16, random yaw.
  Cap at 1,200 pebbles. Refill at 8 m of travel, skip above 150 m from ground and when masks are absent.
  Since stones spawn below the snow line, skip even the ground query when the focus exceeds
  sea level + `snowStartM` + 150 m. Resume the local height check below this limit.
  Dispose only instance buffers, leaving shared assets to the vegetation owner.

### 2.13 Upland transitions

Keep the four CPU weights and erosion masks. At shared vertices use the native gradient
at every LOD to prevent material and lighting jumps between chunks. On textured terrain,
square each interpolated weight, multiply by the sampled green channel plus 0.17 and renormalize before
mixing albedo, normals and roughness. A zero weight must remain zero. Use 0.82 dry roughness
on stone and 0.95 on grass, with a cooler mineral tint and broad patches of dry pasture.
Break up the pasture with the existing grass noise, avoiding extra map lookups.
Check stable seam normals and splats on a curved field in `terrain-smooth-geometry.test.ts`.

## 3. Parameters
| Name | Value | Unit | Notes |
|---|---|---|---|
| sandMaxM | 3 | m | above sea |
| sandBlendM | 4 | m | |
| snowStartM | 600 | m | |
| snowFullM | 660 | m | |
| snowMaxSlope | 0.45 | — | 1 − ny |
| rockSlopeStart / rockSlopeFull | 0.18 / 0.32 | — | |
| rockHeightM | 470 | m | bare rock above treeline |
| edgeNoise | 0.08 | — | jitter amplitude |
| tileSizeM | grass 12, sand 10, rock 18, snow 14 | m | one texture repeat |
| macroScale | 0.13 | × | second sample frequency |
| macroStrength | 0.35 | — | |
| underwaterDarken | 0.5 | — | at seaFloor |
| normalStrength | sand 0.8 · grass 0.9 · rock 1.2 · snow 0.6 | — | tangent XY scale |
| normalFadeStartM / normalFadeEndM | 150 / 900 | m | detail normal distance fade |
| detailNormals | low off · medium lite · high full · ultra ultra | — | keyed by `graphics.terrainDetail` |
| microNormal tileDivisor / strength / fadeEndM | 4.5 / 0.55 / 120 m | — | ultra |
| grassVariation | low 0 · medium 0.35 · high 0.5 · ultra 0.6 | — | keyed by `graphics.terrainDetail` |
| antiTiling | on medium+ · rotationDeg 37 · scale 0.81 · offset 0.31/0.57 tiles · noiseTiles 2.3 · blend 0.3 – 0.7 | — | rule 11 |
| grassVariationScaleM / grassVariationTint | 92 m / 1.65, 1.18, 0.82 | — | |
| erosion | gullyRock 0.6 · gullySlopeMin 0.08 · riverbedSand 0.7 · riverbedFlowMin 0.6 · screeRock 0.5 · screeSlopeMin 0.12 | — | see terrain-erosion.md §6 |
| tint (linear RGB ×) | sand 1.05/1.0/0.95 · grass 0.42/0.86/0.84 · rock 1.14/1.22/1.32 · snow 1.1/1.1/1.12 | — | the grass source photograph is dry tan |

## 4. Textures (CC0, Poly Haven)
| Layer | Asset | Map | Source size (1k JPG) |
|---|---|---|---|
| grass | `aerial_grass_rock` | diffuse | 667 KB |
| rock | `aerial_rocks_02` | diffuse | 786 KB |
| sand | `coast_sand_01` | diffuse | 961 KB |
| snow | `snow_02` | diffuse | 325 KB |

Originals in `assets-src/textures/` (not shipped). Shipped copies in `public/assets/textures/terrain/{grass,rock,sand,snow}.webp`, re-encoded to WebP q82 in Blender (Standard view transform so colours are unchanged): 222 + 305 + 278 + 84 KB = **889 KB**. 
Normal maps (phase 2, approved for download by the user 2026-12-11): `*_nor_gl_1k.jpg` of the same four assets (905 KB + 1.18 MB + 1.15 MB + 1.08 MB), originals in `assets-src/textures/`, shipped as `public/assets/textures/terrain/{grass,rock,sand,snow}_nor.webp` (q85, loaded as non-colour data, converted in Blender with no colour transform): 289 + 379 + 349 + 340 KB = **1.36 MB**.
Credits in `assets/CREDITS.md`.

## 5. Interfaces
- `terrainLayerWeights(heightAboveSeaM, normalY, jitter, cfg, surface?) → [sand, grass, rock, snow]` (pure; `surface = { flow, deposit }`).
- `buildSmoothTerrainGeometryData(hf, { …, masks? })` / `createSmoothTerrainGeometry(…, masks?)` pass per-vertex erosion masks.
- `buildTerrainGeometryData(hf, { …, shading: 'flat' | 'smooth' })` adds `splat` when `smooth`.
- `createTexturedTerrainMaterial(textures, cfg, seaLevelM, seaFloorM, normalMode?, grassVariation?, antiTiling?)` → `MeshStandardNodeMaterial` (TSL).
- `antiTileUv(u, v, cfg.antiTiling)` (pure), `antiTiledSample(texture, uv, at | null)` (TSL) — `terrain-anti-tiling.ts`.
- `loadTerrainTextures(loader)` → `Promise<TerrainTextures | null>` (null if a colour map fails; `normal` is null if only normal maps fail).
- `TerrainTextures = { color: Record<layer, Texture>, normal: Record<layer, Texture> | null }`.
- `blendDetailNormal(n, t, strength) → [x,y,z]` (pure, `detail-normal.ts`).

## 6. Out of scope (this step)
Roughness/AO maps, parallax, scattered vegetation (see [scatter](scatter.md)), texture arrays/KTX2.

## 7. Acceptance criteria
- [x] Verify that high flight performs no riverbed terrain reads and descent restores the stones.
- [x] Weights sum to 1 and are each in [0,1] (tests)
- [x] Beach → sand, meadow → grass, cliff → rock, peak → snow, steep peak → rock (tests)
- [x] Smooth normals point up on flat ground and tilt correctly on slopes (tests)
- [x] `splat` attribute present with 4 components per vertex (tests)
- [x] Textured island visible in browser on medium/high, vertex colours on low
- [x] Missing texture → vertex-colour fallback, no crash (`loadTerrainTextures` returns null; environment uses vertex colours)
- [x] Shipped colour textures ≤ 1.2 MB total; normal maps ≤ 1.5 MB
- [x] UDN blend: zero detail → unchanged normal; unit length; tilts towards the detail direction (tests)
- [x] Browser (medium/high): visible surface relief on rock/sand/grass at low altitude; no shimmer far away
- [x] Missing normal maps → textured terrain without detail normals, no crash
- [x] Erosion masks: no surface → unchanged; gullies/scree → rock; riverbed → sand; sums to 1 (tests)
- [x] Anti-tiling: second sample never lands on the same texel one tile over; texel size ≈ base; on medium+ only (tests);
      browser (High): the grass grid is gone near the pad

- [x] Test wetness boundaries, seamless relief, tier limits, deterministic river placement, terrain triangle contact and mask fallback.

## Changelog

- 2026-12-19 — Omit the distant mountain draw entirely when the view misses its full elevation band, including the maximum shake margin. Verified views at sea level, on the horizon and at altitude. Owner files include `src/render/environment/{highland-sky-range,island-environment,island-environment.test,terrain-countryside.test}.ts`.
- 2026-12-19 — Switched Low to indexed terrain with baked layer colours in `terrain-mesh.ts`. Added fine and broad surface variation in `material-factory.ts`. Tested shared vertices, skirt colour and LOD continuity in `terrain-geometry.test.ts`.
- 2026-12-19 — Add inexpensive surface grain on Low. Owner files include `src/render/materials/material-factory.ts` and `src/render/environment/crater-geometry.test.ts`.
- 2026-12-15 — Implemented native gradients, normalized layer blending and upland tints. Checked the shared-vertex test and the flight view.
- 2026-12-15 — Specified coherent LOD gradients and material transitions across uplands.

- 2026-12-13 — Kept pebbles off the roads, runway and [course sites](target-course.md).
- 2026-12-13 — Defer all eight map requests on Low terrain detail. Verified the first upgrade
  in the browser and covered late disposal, fallback geometry and rapid changes with tests.
- 2026-12-13 — Implemented the snow-line height bound and read the configured radius directly
  to avoid per-frame allocations. Verified the cutoff and return in `terrain-pebbles.test.ts`.
- 2026-12-13 — Specified a height bound for skipping riverbed queries during high flight.
- 2026-12-13 — Shared the triangle interpolation used for pebble placement, flow masks and Distance Run ground queries.
- 2026-12-12 — specified wet shoreline, cliff relief and riverbed stones in §2.12.
- 2026-12-09 — draft
- 2026-12-11 — implemented. Textures downloaded from Poly Haven and converted in Blender. Added per-layer `tint` (the aerial grass photo is dry tan grass) and normalised the macro variation by each texture's average (lowest mip); the first version used a fixed 0.45 and darkened everything. `graphics.terrainTextures` flag: low = off.
- 2026-12-11 — phase 2: detail normal maps (UDN blend, triplanar on rock, distance fade). `TerrainTextures` is now `{ color, normal }`; normal maps load independently (failure → no detail normals). Triplanar weights now use the geometric normal (`normalWorldGeometry`). Known, pre-existing: the grass colour texture shows a faint 12 m tiling grid from altitude (not caused by the normals; candidate for a later anti-tiling pass).
- 2026-12-11 — GPU profile (1280×960, WebGPU, frame time measured by rendering 40 frames and waiting for the GPU queue): the terrain shader was ~12 of 16.5 ms on medium. Replaced the per-pixel lowest-mip average samples with CPU-measured averages and added `detailNormals` modes. Whole frame now: low ≈ 1–3 ms, medium ≈ 11–13, high ≈ 15–17, ultra ≈ 17–18.
- 2026-12-11 — Ultra richer than High: micro normal octave + grass colour patches. GPU frame (same setup): low 1.3–1.6 · medium 10.5–10.8 · high 15–15.2 · ultra 20.7–20.9 ms (budget 20–22).
- 2026-12-12 — rule 11 anti-tiling (fixes the 12 m grass grid noted above); grass colour patches now from medium
  (0.35 / 0.5 / 0.6). GPU time not yet re-measured.
- 2026-12-12: 10 km map — snow 600→660 m, rock height 470 m (blend 60). Terrain drawn by chunked LOD (terrain-lod.md).
- 2026-12-12 — erosion masks feed the splat weights (rule 10, `erosion` config). Known, pre-existing: rock and grass textures show a visible tiling grid from mid range — candidate for an anti-tiling pass.
- 2026-12-12 — implemented §2.12. Six detail tests cover the shader inputs, deterministic triangle-aligned stones and the shipped island riverbed at x 1200 m, z 2100 m.
