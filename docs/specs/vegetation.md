# Vegetation (realistic trees, distance stand-ins, wind, ground cover)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [scatter](scatter.md), [terrain-material](terrain-material.md), [terrain-erosion](terrain-erosion.md), [graphics-settings](graphics-settings.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `assets-src/blender/build_vegetation_01.py`, `public/assets/models/vegetation-01.glb`, `src/config/vegetation.ts`, `src/render/environment/vegetation-models.ts`, `vegetation-lod.ts`, `wind.ts`, `ground-cover-placement.ts`, `ground-cover.ts`, `scatter.ts` (tree LOD) |

## 1. Purpose
The v1 trees are 70-triangle cones and blobs; from the launch pad the island reads as a toy. This step replaces them
with **real-size trees designed in Blender** (branch structure, needle and leaf cards with painted alpha textures),
keeps forests affordable with **crossed-card stand-ins** past a distance, makes trees **sway in the wind** with
**sun-lit leaf translucency**, and fills the ground near the camera with **grass tufts and bushes**.
No downloads: every texture is painted by the Blender build script.

## 2. Assets (`assets-src/blender/build_vegetation_01.py` → `public/assets/models/vegetation-01.glb`)
Built by script, deterministic (fixed seed), real-world size, origin at the ground contact, Blender +Z up.

| Object | What | Size | Triangle budget |
|---|---|---|---|
| `Tree_Pine` | spruce-like conifer: tapered trunk, whorls of drooping branches, two crossed needle-spray cards per branch | ≈ 16 m tall | ≤ 3500 (2898) |
| `Tree_Broadleaf` | oak-like: trunk, 4 limbs, branches and twigs, 3 leaf-cluster cards per tip + 115 crown-filler cards | ≈ 12 m tall, crown ≈ 10 m | ≤ 4000 (≈ 1660) |
| `Tree_Pine_Far`, `Tree_Broadleaf_Far` | 3 vertical quads crossed at 60° with a Blender render of the tree (stand-in) | same as the tree | 12 (each quad split in half) |
| `Bush_A` | leaf-cluster cards around a short stem | ≈ 1.3 m | ≤ 300 (92) |
| `Grass_A` | 3 crossed grass-blade cards | ≈ 0.6 m | ≤ 12 |
| `Rock_A` | boulder (unchanged design from v1) | ≈ 3 m | ≤ 80 |

**Textures** (embedded PNG, painted with numpy in Blender): `bark` (tileable, 512²), `needles`, `leaves`,
`grass` (alpha cut-outs, 512² / 256²), stand-in renders `pine_far` / `broadleaf_far` (Cycles, transparent
background). Total GLB ≤ 3 MB (≈ 1.3 MB). The `sway` attribute is exported by name (`export_vertex_color="NAME"`).
Run: `blender --background --factory-startup --python-expr "P='<repo>/assets-src/blender/'; exec(open(P+'build_vegetation_01.py').read())"` (≈ 20 s).

**Vertex data:** colour attribute `sway` (R = bend weight: 0 at the trunk base → 1 at branch tips, ∝ height²;
G = leaf flutter weight: 1 on needle/leaf/grass cards) used only by the wind shader.
**Card normals:** foliage card normals point away from the crown centre (soft, volumetric lighting instead of
flat-card facets). Stand-in quads likewise (from the tree's mid-height axis).

## 3. Rendering
1. **Detail levels:** each tree kind is drawn as the full model within `lodDistanceM` of the focus and as its
   stand-in beyond. Split per refill (scatter.md §2) — pure function `splitByDistance` (tested).
2. **Materials:** one `MeshStandardNodeMaterial` per glTF material (`createVegetationMaterial`); foliage materials
   use alpha-test (`alphaTest` 0.5, double-sided, no blending → no sorting cost) and `normalNode = normalViewGeometry`
   so the outward crown normals are **not flipped on back faces** (three.js flips them for double-sided materials).
   The GLB is loaded once (`vegetation-models.ts`) and shared by the tree scatter and the ground cover.
3. **Wind** (all vegetation): `positionNode` adds
   `windDir · amp · sway.r · (sin(ωt + φ) + 0.35 sin(2.3ωt + 1.7φ)) + flutter · sway.g · sin(7ωt + φ·3)`,
   φ = (x + 1.3 z) · phasePerM from world x/z (neighbouring trees out of phase). Runs after instancing, so directions
   are in world space. CPU mirror `windOffset` (tested). Rocks do not sway.
4. **Leaf translucency** (needles, leaves, bush, grass): `emissive += albedo · translucency · max(0, dot(viewDir, sunDir))⁴`
   — foliage glows when the sun is behind it.
5. **Ground cover** (`grass`, `bush`): its own layer, camera-centred 32 m cells placed lazily (only cells entering the
   radius are computed), pure tested placement `groundCoverPlacements`. Accepted on grass (terrain-material weights
   incl. erosion masks — none in riverbeds or on rock), not inside the pad clearance, under the slope limit.
   Instances fade (scale → 0) over the last 30 % of the radius. Hidden when the focus is more than
   `maxFocusHeightM` above the ground.

## 4. Parameters (`src/config/vegetation.ts`)
| Name | low | medium | high | ultra | Notes |
|---|---|---|---|---|---|
| lodDistanceM (full tree → stand-in) | 90 | 140 | 200 | 260 | per `graphics.vegetation` |
| grass radius m | 0 | 45 | 70 | 100 | 0 = off |
| bush radius m | 0 | 90 | 130 | 180 | |

| Name | Value | Notes |
|---|---|---|
| grass spacingM / density | 1.1 / 0.85 | jittered global grid (cells line up across rects) |
| bush spacingM / density | 8 / 0.3 | |
| grass scale | 1.1 – 1.9 | of the 0.6 m tuft (first 0.7 – 1.3 was too small to notice) |
| bush scale | 0.6 – 1.7 | |
| maxInstances (per kind) | 24000 | |
| fadeFraction | 0.3 | |
| phasePerM | 0.07 | wind phase per metre |
| maxSlope (grass, bush) | 0.35 | 1 − normalY |
| padClearanceM | 10 | beyond the pad's flat radius |
| cellM | 32 | ground-cover cell |
| refreshMoveM | 6 | re-fill after the focus moved this far |
| maxFocusHeightM | 250 | above ground; higher → no ground cover |
| wind dir / ω / amp (trees) | (0.8, 0.6) / 0.9 rad/s / 0.35 m | |
| flutter amp | 0.04 m | |
| grass amp | 0.12 m | |
| translucency | 0.35 | |

Tree placement, density and the instance budget stay in [scatter](scatter.md); trees are now real size, so tree
spacing and scale ranges there are retuned (pine 0.85 – 1.25 of 16 m, broadleaf 0.85 – 1.2 of 12 m).

## 5. Interfaces
- `splitByDistance(instances, x, z, lodDistanceM) → { near, far }` (pure).
- `groundCoverPlacements(hf, opts) → GroundCoverInstance[]` (pure), `groundCoverCellsAround(x, z, radiusM, cellM)`,
  `groundCoverFade(d, radiusM, fadeFraction)`.
- `windOffset(wind, x, z, swayR, swayG, t, ampM)` (CPU mirror), `createVegetationMaterial(source, opts)` →
  `MeshStandardNodeMaterial` (wind + translucency + foliage normals).
- `loadVegetationModels(sunDir)` / `lazyVegetationModels(sunDir)` (shared, load once), `disposeVegetationModels`.
- `createGroundCoverLayer(world, loadModels)` → `{ group, setQuality, update(focus), instanceCount, dispose }`.
- `createScatterLayer(world, focus, loadModels)` (scatter.md) — trees split near/far with `splitByDistance`.

## 6. Out of scope
Octahedral (view-dependent) impostors, tree collision, seasonal variation, per-leaf animation, downloaded scans.

## 7. Acceptance criteria
- [x] Blender build: budgets above met; required nodes present; foliage MASK + double-sided; sway colours; GLB ≤ 3 MB
      (`vegetation-asset.test.ts` reads the GLB)
- [x] `splitByDistance` exact at the boundary; `groundCoverPlacements` deterministic, seamless across rects, only on
      grass, none on riverbeds/rock/water/pad, respects slope (tests on the shipped island)
- [x] Wind: zero sway weight → no movement; bounded; out of phase between trees (CPU mirror, tests)
- [x] Browser: realistic trees around the pad, stand-ins far away, grass and bushes near the ground, no console
      errors (checked 2026-12-12 on High)
- [ ] GPU frame time per preset re-measured (the browser pane throttles WebGPU; to do on a real browser window)

## Changelog
- 2026-12-12 — implemented: GLB built headless; shared model loader; tree LOD; wind + translucency materials;
  ground-cover layer; grass tuned larger/denser after the browser check; leaf painter NaN fixed (sin(π) < 0 in
  float32); bark fissures straightened
- 2026-12-12 — created (user: "do everything" — realistic trees, stand-ins, wind, ground cover)
