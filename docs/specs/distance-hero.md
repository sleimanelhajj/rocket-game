# Distance Run · WX-17 artwork

> **2026-12-18 · Archived** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Archived the single-vehicle art reference. The campaign release excludes these assets.
>
> Owner files include `src/render/missile/fleet.ts`.

| Field | Value |
|---|---|
| Status | archived |
| Stage | 1 |
| Depends on | [View](missile-view.md), [career cosmetics](career-cosmetics.md) |
| Owner files | `assets-src/blender/build_distance_hero.py`, `hero_mesh.py`, `hero_trim.py`, `hero_materials.py`, `assets-src/distance-hero.blend`, `public/assets/models/tomahawk.glb` |

## Purpose

Replace the Distance Run player's painted livery with an original fictional hard-surface model. A pale sage shell, dark enamel insets, satin metal reveals and amber details must read from the workshop and the chase view. Keep the game, scenery, physics, collision and existing lighting independent of the art.

## Asset contract

- Retain the GLB path and `tomahawk` root for compatibility. Model axes are Blender −Y forward, +Z up, exported +Z forward, +Y up. Keep the existing centred origin, end planes, span and both effect sockets.
- The permanent cladding, accent plates and end treatments must look complete with the three optional layers hidden. Close exposed end faces when a cosmetic detaches.
- Preserve the names expected in `VEHICLE_MODELS.missile`. Keep `wings` and `fins` as single indexed siblings with identity transforms. Entire disconnected islands must belong to a single side of every split used in `career-cosmetics.ts`. Keep each breakaway piece under its own named parent.
- Give the shell a continuous chart with the seam underneath. Reserve separate charts for broad planar art and the crown strip. Reuse dedicated trim regions for smaller details. Use original 4096 × 4096 base colour, tangent-space normal and packed occlusion/roughness/metallic images. This hero asset is exempt from the historical low-poly and palette budgets.
- Retain editable meshes, live bevels and face-weighted normals in the source. Evaluate modifiers on GLB export. Embed all three image maps and include UVs, normals and tangents.
- Bake local contacts into the `Contact` vertex attribute, exported as `COLOR_0`. Cast 24 cosine-weighted rays per source vertex over 0.075 scene units with a maximum darkening of 43%. Bake the permanent shell and each independent cosmetic group separately so hidden items leave no shadow.

## Working in Blender

Open `assets-src/distance-hero.blend` with the [texture directory](hero-materials.md) beside it under `textures/distance-hero/`. Select linked geometry in Edit Mode to work on individual plates or inserts. The studio camera and three softboxes are available for F12 stills. They live only in the source scene.

The file shows the original diagonal pose for the four small panels. The game rotates the two pairs into their display positions. Hide `intake`, `wings` and `fins` to inspect the starter. Hide the complete `booster` hierarchy for the separated version.

Follow the [Blender rebuild procedure](../../assets-src/blender/README.md). The script recreates both files, including the contact bake. Store any manual edits in a separate copy first.

## Review

Run the shipped model tests. Check the starter and upgrades in the workshop, in flight and in a separate turntable scene. Inspect both sides, the underside seam and the end treatments in neutral, sunny and overcast light. Check for reversed lettering, floating details, shading discontinuities, shimmering and exposed gaps on separation.

## Changelog

- 2026-12-15 — Completed three render passes. Corrected the cap unwrap, moved hardware out of the markings, shaped the rear panel reveals and removed an overlap visible in close-up. Verified the three embedded images against the source files and reopened the editable scene for a Cycles preview.
- 2026-12-15 — Specified the fictional WX-17 presentation and existing animation contract.
