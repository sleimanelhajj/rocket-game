# Single-aircraft maintenance bay

| Field | Value |
|---|---|
| Status | implemented in Blender and verified in Chrome |
| Owner files | `assets-src/blender/{course_maintenance,build_course_01}.py`, `src/render/environment/course-models.asset.test.ts` |
| Integration | [Course art](course-art.md) and the existing course asset tests |

## Design

Place the `Maintenance` mesh at the center of a 78 × 48 m footprint, with a maximum height near 24 m. The entrance faces game +Z. Give the shed a broad rectangular profile, two narrow service roofs, exposed steel framing and a clear view through the central skylight. Keep the aircraft separate. Its center is at local X 0, Z 5 on a slab below 0.10 m. Keep the central lane clear from the rear of the aircraft to the threshold.

Use cool ribbed cladding, daylight glazing, pale concrete, a painted yellow crane, red rolling tool chests, a raised access deck with stairs, hoses and warm task lamps. Floor paint should show the taxi path and service zones. Keep the exterior apron entirely in the airfield model.

## Acceptance

The root must have a single vertex-painted mesh with fewer than 11,000 triangles. Check bounds, clearance, visible normals, placement of details and the silhouette in Blender before course export.

## Changelog

- 2026-12-19 — Blender 5.3.1 validated the 5,618-triangle mesh at 78 × 24 × 48 m. Reviewed a front oblique render for the open lane, service roofs and crane. Reduced the yellow paint saturation after the initial export test. All 25 course asset tests passed on re-export.
- 2026-12-19 — Specified a separate maintenance shed with an open central roof.
