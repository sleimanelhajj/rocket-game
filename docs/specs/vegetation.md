# Vegetation (realistic trees, distance stand-ins, wind, ground cover)

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Use vegetation-01 in production to avoid a second live woodland rebuild. Development can inspect the detailed set.
>
> Owner files include `src/render/environment/{scatter,vegetation-models,packed-model}.ts, scripts/runtime-delivery.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [scatter](scatter.md), [terrain-material](terrain-material.md), [terrain-erosion](terrain-erosion.md), [graphics-settings](graphics-settings.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `assets-src/blender/build_vegetation_01.py`, `assets-src/vegetation-01.blend`, `assets-src/textures/vegetation/`, `public/assets/models/vegetation-01.glb`, `src/config/vegetation.ts`, `src/render/environment/vegetation-models.ts`, `vegetation-lod.ts`, `vegetation-lod.test.ts`, `vegetation-variation.ts`, `vegetation-variation.test.ts`, `vegetation-asset.test.ts`, `tree-clearance.ts`, `tree-clearance.test.ts`, `src/game/app.ts`, `wind.ts`, `ground-cover-placement.ts`, `ground-cover-placement.test.ts`, `src/sim/world/heightfield.ts`, `ground-cover.ts`, `ground-cover.test.ts`, `scatter.ts` (tree LOD), `src/sim/world/target-course.ts`, `src/render/environment/civilian-plots.ts` |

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
| `Tree_Pine_B` | shorter, slimmer pine with bare lower trunk to 2.2 m, shorter whorls | ≈ 14 m | ≤ 3500 |
| `Tree_Broadleaf_B` | leaning trunk, three main limbs, off-centre oval crown | ≈ 11 m | ≤ 4000 |
| `Tree_Pine_B_Far`, `Tree_Broadleaf_B_Far` | corresponding Blender-rendered crossed cards | same as variant | 12 each |
| `Tree_Pine_Far`, `Tree_Broadleaf_Far` | 3 vertical quads crossed at 60° with a Blender render of the tree (stand-in) | same as the tree | 12 (each quad split in half) |
| `Bush_A` | leaf-cluster cards around a short stem | ≈ 1.3 m | ≤ 300 (92) |
| `Grass_A` | 3 crossed grass-blade cards | ≈ 0.6 m | ≤ 12 |
| `Rock_A` | boulder (unchanged design from v1) | ≈ 3 m | ≤ 80 |

**Textures** (embedded PNG, painted with numpy in Blender): `bark` (tileable, 512²), `needles`, `leaves`,
`grass` (alpha cut-outs, 512² / 256²), stand-in renders `pine_far` / `broadleaf_far` (Cycles, transparent
background). Total GLB ≤ 3 MB (≈ 1.86 MB). The `sway` attribute is exported by name (`export_vertex_color="NAME"`).
Run with Blender 5.3 in PowerShell. Replace `<repo>` with the absolute repository path using forward slashes.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' --background --factory-startup --python-exit-code 1 --python-expr "P='<repo>/assets-src/blender/'; exec(open(P+'build_vegetation_01.py', encoding='utf-8').read())"
```

**Vertex data:** colour attribute `sway` (R = bend weight: 0 at the trunk base → 1 at branch tips, ∝ height²;
G = leaf flutter weight: 1 on needle/leaf/grass cards) used only by the wind shader.
**Card normals:** foliage card normals point away from the crown centre (soft, volumetric lighting instead of
flat-card facets). Stand-in quads likewise (from the tree's mid-height axis).

## 3. Rendering
### Distance Run camera clearance
Keep the original trees and their shadows. In Distance Run flight and impact playback only,
mask tree fragments that block the camera's line of sight. Use a per-camera sphere centred
halfway to the subject, extending three game units past either end. Other cameras, including
shadow passes, have no mask. Disable the cutaway immediately on mode exit, in the garage or
on the pad. Never edit tree placements or the Blender assets. Test camera isolation, bounds,
motion and reset. During a replay blast shorten the visibility cutaway by a small
margin near contact so fallen trees on the ground stay visible.

1. **Detail levels.** Full trees use a 3D radius `lodDistanceM` from focus to the placed tree origin, including the boundary.
   More distant trees use stand-ins. Radius zero forces stand-ins. Refill and batching follow [scatter](scatter.md) §2.
2. **Materials.** Use one node material per glTF part (`createVegetationMaterial`). Foliage uses
   `alphaTest` 0.5, double-sided, with outward crown normals on both sides. Blend the
   distant cards’ normals 76% toward world up to avoid discontinuities on crossing planes.
   The GLB is loaded once (`vegetation-models.ts`) and shared by the tree scatter and the ground cover.
3. **Wind** (all vegetation): `positionNode` adds
   `windDir · amp · sway.r · (sin(ωt + φ) + 0.35 sin(2.3ωt + 1.7φ)) + flutter · sway.g · sin(7ωt + φ·3)`,
   φ = (x + 1.3 z) · phasePerM from world x/z (neighbouring trees out of phase). Runs after instancing, so directions
   are in world space. CPU mirror `windOffset` (tested). Rocks do not sway.
4. **Leaf translucency** (needles, leaves, bush, grass). Use diffuse Lambert lighting on
   alpha-tested foliage to avoid broad specular highlights on flat cards. Retain the PBR
   material on rocks and bark. Compensate for the dark baked albedo of the local pine, leaf and grass textures in linear light before canopy exposure and weather. Apply the same correction at all vegetation levels to avoid a colour jump on settings changes. Keep a small diffuse fill on the cutouts and add
   `emissive += albedo · translucency · max(0, dot(viewDir, sunDir))⁴`
   — foliage glows when the sun is behind it. A uniform follows the live sun vector as [daylight](sky-weather.md) changes.
5. **Ground cover** (`grass`, `bush`): its own layer, camera-centred 32 m cells placed lazily (only cells entering the
   radius are computed), pure tested placement `groundCoverPlacements`. Accepted on grass (terrain-material weights
   incl. erosion masks — none in riverbeds or on rock), not inside the pad clearance, under the slope limit.
   Instances fade (scale → 0) over the last 30 % of the radius. Hidden when the focus is more than
   `maxFocusHeightM` above the ground.
   Above sea level + `rockHeightM` + `maxFocusHeightM`, hide the entire group without
   querying the ground. The zero-jitter grass weight vanishes by `rockHeightM`.
   Below that bound keep the local height check, including at elevated meadows.
   Once all cells are ready, repeat calls at the same horizontal position reuse the previous selection.
   Continue vertical visibility checks. A first fill, descent after hiding or quality change recomputes
   coverage. While streaming, process up to six new cells each frame even when stopped.
   Copy the refill position so horizontal motion accumulates correctly for a mutable focus.
   Preserve cell order, fade and caps without flattening all candidate arrays into one per refill.
   Cache each plant's fixed colour and rotation on placement so movement only changes its distance fade.
   Fill the initial pad view immediately. After flying above the height cutoff, reuse any nearby
   cached cells on descent and generate at most six missing cells per frame, nearest first, until
   coverage is complete. Test the squared radius before applying a distance fade. Only plants
   in the fade band need a square root.
6. **Tree diversity.** Medium and above mix roughly equal numbers of the primary and alternate silhouettes. A stable hash of floored X/Z and salt 89 selects the alternate below 0.5. The same decision survives changes in distance, density and order. Retain the original tree where either alternate asset is missing. Apply a per-tree linear RGB multiplier (1 + 0.16s, 1 + 0.04s, 1 − 0.12s) on top of brightness jitter where s is the existing shade in [−1,1]. Rocks keep brightness alone.
7. **Dry grass.** All meadow presets (Medium+) give a subset of `Grass_A` instances straw colour and a taller, thinner silhouette. Dry when sin(0.18x + 0.09z) + sin(0.32z − 0.07x) + 0.65s > 1, coordinates in metres. Multiply linear RGB by (1.62, 1.13, 0.89) and XYZ scale by (0.83, 1.13, 0.83), preserving distance fade, wind and the same instance budget. Bushes stay green, spread horizontally by 1.17× and sink their roots by 0.16 m times the final scale. Ground-cover roots and tips have a vertical diffuse gradient. Verify the material split and root placement in tests.

### Distance Run
On a change of world, empty the ground-cover placement cache and hide stale plants until the
next update. Use the new world for height and mask queries while retaining the existing
instance buffers, materials, plant sizes, radii, loading budget and per-kind limits.
On slopes, use the [active surface](terrain-authoring.md#31-height-sampling) for both plant height and slope rejection.

## 4. Parameters (`src/config/vegetation.ts`)
| Name | low | medium | high | ultra | Notes |
|---|---|---|---|---|---|
| lodDistanceM (full tree → stand-in) | 90 | 140 | 148 | 260 | per `graphics.vegetation` |
| grass radius m | 38 | 45 | 70 | 100 | 0 = off |
| bush radius m | 55 | 90 | 130 | 180 | |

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
| padClearanceM | 10 | beyond the visible 22 m concrete marker, independent of the flat terrain radius |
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
- `splitByDistance(instances, focus, lodDistanceM) → { near, far }` and `nearTreeBatches(near, focus, lodDistanceM)` (pure).
- `groundCoverPlacements(hf, opts) → GroundCoverInstance[]` (pure), `groundCoverCellsAround(x, z, radiusM, cellM)`,
  `groundCoverFade(d, radiusM, fadeFraction)`.
- `windOffset(wind, x, z, swayR, swayG, t, ampM)` (CPU mirror), `createVegetationMaterial(source, opts)` →
  `MeshLambertNodeMaterial` for cutouts, `MeshStandardNodeMaterial` for solid surfaces.
- `loadVegetationModels(sunDir)` / `lazyVegetationModels(sunDir)` (shared, load once), `disposeVegetationModels`.
- `createGroundCoverLayer(world, loadModels)` → `{ group, setQuality, update(focus), instanceCount, dispose }`.
- `createScatterLayer(world, focus, loadModels)` (scatter.md) — trees split near/far with `splitByDistance`.

## 6. Out of scope
Octahedral (view-dependent) impostors, tree collision, seasonal variation, per-leaf animation, downloaded scans.

## 7. Acceptance criteria
- [x] Skip terrain reads and cell work at altitude and resume cover on descent.
- [x] Check stationary reuse, mutable focus motion, height cutoff and deferred streaming while stationary.
- [x] Both variant meshes are distinct from the originals, with matching alpha-tested stand-ins. Variant selection and dry patches are deterministic, with no new draws for grass.
- [x] A climb past the tree-detail radius selects only stand-ins even at the same X/Z. Every near tree belongs to exactly one batch including grid boundaries (`vegetation-lod.test.ts`, `scatter.test.ts`).
- [x] Blender build: budgets above met; required nodes present; foliage MASK + double-sided; sway colours; GLB ≤ 3 MB
      (`vegetation-asset.test.ts` reads the GLB)
- [x] `splitByDistance` exact at the boundary; `groundCoverPlacements` deterministic, seamless across rects, only on
      grass, none on riverbeds/rock/water/pad, respects slope (tests on the shipped island)
- [x] Wind: zero sway weight → no movement; bounded; out of phase between trees (CPU mirror, tests)
- [x] Browser: realistic trees around the pad, stand-ins far away, grass and bushes near the ground, no console
      errors (checked 2026-12-12 on High)
- [x] GPU queue measurements for each preset on the current vegetation/AO baseline are tracked in [graphics settings](graphics-settings.md).

## Meadow edge

Feather detail from 32 to 57 m off the centre of the working pad. Avoid an obvious ring of matching cutouts. Grass at the nearest limit keeps 35% height, reaching full variation at 57 m. Blend normals 68% toward the sky on grass only. Use a 50% distance fade on grass and keep shrub falloff unchanged. High uses full trees within 148 m.

## Avoid redundant meadow work

**Status** Implemented and tested · Owner files `src/render/environment/{ground-cover,ground-cover.test,scatter,scatter.test}.ts`.

A camera-only change can recull grass and change its detail. Reuse the view-independent shrub batches when the focus, cells and models stay fixed. Refill every kind after a move, new cell, world swap, altitude return or model change. Reuse the fixed pad-edge height multiplier per plant. Preserve density, placement, wind and damage. [Scatter](scatter.md) uses immutable root identity for tree and rock batches.

## Changelog

- 2026-12-19 — Avoid redundant meadow work.

- 2026-12-19 — Kept the camera sightline clear in replay without masking fallen trees around the contact point.
- 2026-12-19 — Calibrated the foliage shader against the bundled pine, broadleaf and grass midtones. Increased diffuse fill for open meadow plants. Added regression checks in `wind.test.ts`.
- 2026-12-19 — Enable nearby cover on Low with 38 m grass and 55 m bushes.

- 2026-12-15 · Tuned meadow edges and near foliage budget from the flight review.
- 2026-12-15 — Implemented the visible meadow, presentation-clock wind and diffuse leaves.
  Checked the new material on the Medium rainy WebGL2 view.
- 2026-12-15 — Specified matte cutouts and embedded shrub roots after viewing the pad, reverse and flight captures.
- 2026-12-15 — Allow ground cover on the meadow beyond 32 m, keeping the concrete and service
  margin clear. Break up the uniform grid in 14 m clumps with deterministic, lower density
  and shorter stalks in the gaps. Keep the existing buffers and tree clearances. Use the
  weather clock for vegetation wind and reduce transmitted light in overcast conditions.
  Check spacing, repeatability and the Medium pad view in `ground-cover.test.ts`.

- 2026-12-13 — Cleared authored [civilian plots](civilian-scenery.md) of trees and ground cover only on the Distance Run course.
- 2026-12-13 — linked foliage backlight to live sun direction without rebuilding vegetation.
- 2026-12-13 — Excluded [Distance Run sites](target-course.md) from ground cover and scattered vegetation.
- 2026-12-13 — Hid the whole ground-cover group above its local cutoff and skipped terrain
  reads above the highest grass plus 250 m. Verified recovery on an elevated meadow in
  `ground-cover.test.ts` and measured the [flight replay](scatter.md#81-high-flight-and-descent).
- 2026-12-13 — Specified a height bound for skipping ground-cover work during high flight.
- 2026-12-13 — Ground cover follows each terrain triangle on Distance Run slopes. Verified placement on both sides of a ridge.
- 2026-12-12 — Limited Ultra re-entry at an uncached location to six new cells per frame
  (previously 124 in the regression case), preserving the initial fill and cached return.
  Skipped distance roots outside the fade band and work after reaching the existing instance cap.
- 2026-12-12 — Specified a bounded descent refill and squared ground-cover radius tests.
- 2026-12-12 — Implemented `GroundCoverLayer.setWorld` and checked plant positions and buffer reuse across mode changes.
- 2026-12-12 — Specified sharing vegetation models and buffers between island scales.
- 2026-12-12 — Cached settled coverage and fixed plant data, removed array flattening and copied refill positions.
  See [scatter §8](scatter.md) for CPU measurements and transform checks.
- 2026-12-12 — Specified ground-cover reuse for stationary and moving views after measuring update CPU time.
- 2026-12-12 — Verified tree clearance at a previously obscured forest impact, with unchanged placements.
- 2026-12-12 — Specified a camera-only tree cutaway after observing an obscured forest impact.
- 2026-12-12 — Blender 5.3.1 generated the alternate pine (1962 triangles) and oak (1328 triangles) with 12-triangle stand-ins. GLB size 1,855,684 bytes. Tested the shipped assets, warm/cool foliage tints and patches of dry grass.
- 2026-12-12 — Implemented altitude-aware LOD and a bounded near-tree grid. Verified partitioning and movement in Vitest.
- 2026-12-12 — implemented: GLB built headless; shared model loader; tree LOD; wind + translucency materials;
  ground-cover layer; grass tuned larger/denser after the browser check; leaf painter NaN fixed (sin(π) < 0 in
  float32); bark fissures straightened
- 2026-12-12 — created (user: "do everything" — realistic trees, stand-ins, wind, ground cover)
