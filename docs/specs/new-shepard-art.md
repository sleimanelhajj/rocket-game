# New Shepard exterior for the NS-13 research flight

| Field | Value |
| --- | --- |
| Status | verified |
| Stage | Civil flight |
| Depends on | [Asset pipeline](asset-pipeline.md) |
| Owner files | `assets-src/blender/build_new_shepard.py`, `public/assets/models/new-shepard.glb`, `src/render/civil/art.test.ts` |

## 1. Purpose

Show an educational exterior impression of the uncrewed research flight of October 13, 2020. Keep the silhouette, markings and traces of reuse legible from the ground and in flight. Proportions and decorative details are artistic estimates from photographs.

## 2. Behaviour

1. The booster and capsule share a common origin at the base. Moving the capsule alone reveals two finished exterior surfaces.
2. The launch view and its reverse show the wordmark and feather together. The default accent is blue.
3. Glazing, paint, dark trim and exposed metal respond separately to scene lighting.

## 3. Parameters

| Name | Value | Unit | Notes |
| --- | --- | --- | --- |
| Height | 18 | scene m | Y up with base at zero |
| Capsule base | 14.9 | scene m | Measured from the stack origin |
| Preferred view | 21 | degrees | From +Z towards +X |
| Web budget | 3 | MiB | One self-contained GLB |
| Geometry budget | 48,000 | triangles | At most 24 drawn primitives |

## 4. Interfaces

Load `/assets/models/new-shepard.glb` with glTF 2.0 support. The scene roots are `Booster` and `Capsule`. To change the livery, recolour `OriginBlue` on a local material instance. All geometry and colours are generated offline.

## 5. Rendering and references

Use the [Blue Origin NS-13 launch report](https://www.blueorigin.com/news/new-shepard-mission-ns-13-launch-updates) for the worn surface, profile of the projecting ring and upper exterior detail. The [NS-13 gallery](https://www.space.com/blue-origin-new-shepard-ns13-launch-success) shows the ascent and capsule. The [earlier NS-11 photographs](https://www.space.com/blue-origin-new-shepard-ns-11-test-flight-photos.html) supplement the views of this vehicle. The artwork uses original geometry and hand-drawn markings. No photos are embedded.

Regenerate from the repository root with `blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_new_shepard.py`. Verify with `npm test -- src/render/civil/art.test.ts`.

## 6. Out of scope

Interiors, engineering geometry, flight logic, animation, launch site and lighting belong outside this asset.

## 7. Acceptance criteria

- [x] The two independent roots load at the specified heights and share a pivot.
- [x] Separate physical materials include a recolourable livery, glazing and metallic details.
- [x] The model loads within both geometry and download budgets.
- [x] Front and reverse views show the feather, lettering, dark windows and weathered base.

The exported model contains 25,784 triangles in 15 primitives, with 10 materials. It weighs 886,052 bytes in Blender 5.3.1. The front and reverse views were checked after reimporting the GLB.

## 8. Open questions

None.

## Changelog

- 2026-12-15 — Built the exterior, tested the exported glTF in Three.js and checked both camera views in Blender.
