# Distance Run hero finishes

> **2026-12-18 · Archived** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Archived the former hero material set. Production hulls use vertex colours.
>
> Owner files include `assets-src/blender/build_campaign.py`.

| Field | Value |
|---|---|
| Status | archived |
| Depends on | [Asset pipeline](asset-pipeline.md), [Career cosmetics](career-cosmetics.md) |
| Owner files | `assets-src/blender/hero_materials.py`, `assets-src/blender/paint_hero.py`, `assets-src/blender/hero_markings.py`, `assets-src/textures/distance-hero/` |

## Purpose

Give the starter and upgraded artwork the same manufactured surfaces. Fictional WX-17 graphics belong to the permanent shell. Upgrades can hide individual meshes without exposing gaps in its finish.

## Texture contract

Use one continuous longitudinal unwrap for the illustrated body, separate islands for the illustrated panels and reusable swatches for small parts. The 32-pixel gutters repeat across wrapped seams and extend edge colors on open panels. The Blender material samples UV0 and exports three lossless 4096 × 4096 images.

| File | Encoding | Use |
|---|---|---|
| `base-color.png` | sRGB | Coatings, alloys and printed graphics without directional lighting |
| `normal.png` | linear RGB | Tangent space, positive green along UV +V |
| `orm.png` | linear RGB | R ambient occlusion, G roughness, B metallic |
| `detail.png` | linear RGBA | Artist masks for printed graphics, recesses, surface wear and fine grain. Source only |
| `markings.png` | sRGB + alpha | Original ink before wear, registered to the UV layout. Source only |

## Rebuild

From the repository root, run `python -B assets-src/blender/paint_hero.py` to regenerate all five images. The reference build used Python 3.13, NumPy 2.3.3 and Pillow 11.3.0. Re-export with the Blender script `assets-src/blender/build_distance_hero.py` to update the embedded game textures.

Edit `hero_markings.py` to change the geometric lettering, icons, stamps and pressed lines. The script also runs independently to export just the transparent artwork. Edit `FINISH` in `paint_hero.py` to change the underlying pigments and surface response. The relief field produces the tangent normals. A separate cavity mask controls ambient occlusion around the pressed details and trim. Ink and painted surfaces remain dielectric except where wear exposes metal.

Resolve each main stencil directly from the supersampled artwork. A low-contrast pigment layer keeps the sage and ivory coats even. Variations in the roughness map carry the moving highlights. The ink is more matte than the surrounding enamel. Chip masks follow the exposed lips of the panel lines and exclude the broad contact areas hidden under trim.

## Acceptance

- [x] The starter and upgrade meshes bind UVs, base color, tangent normals, occlusion and metallic-roughness.
- [x] Graphics read correctly on both sides. The bottom seam and island borders remain unobtrusive.
- [x] Moving highlights distinguish satin alloy, enamel and ink. Edge wear stays localized.

## Changelog

- 2026-12-15 — Refined the stencil edges, reduced cloudy paint variation and separated ink and enamel sheen after the macro review.
- 2026-12-15 — Authored the 4K atlas and custom stencils. Verified the Blender export against the source PNGs and checked decal coverage on the exported meshes.
