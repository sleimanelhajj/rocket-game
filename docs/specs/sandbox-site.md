# Sandbox site

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [City districts](city-sites.md), [Course](target-course.md) |
| Owner files | `src/sim/world/{sandbox-site,sandbox-site.test}.ts`, `src/render/environment/{sandbox-view,sandbox-view.test,city-gardens}.ts` |

## Placement and contact

Keep the full 38 × 28 m depot footprint level on all 63 lots. Project an immutable layout onto the current terrain at each piece centre. Group buildings into one district without roads, gardens or walkers. Its contact radius must cover the outside corners of every lot. Supply that district alongside existing cities for structure contacts and building damage. Use course dimensions, player IDs and zero rewards for stationary military targets. Empty layouts contribute no sites.

## Rendering

Reuse the city and course model views. Keep the same view during a launch, including blast animations and settled damage. Release both views on replacement, exit or disposal. Verify model placement and cleanup with local assets.

## Changelog

- 2026-12-19 — Defined sandbox placement, contact and view lifecycle.

- 2026-12-19 — Implemented terrain projection, city and course rendering, impact and reset handling. Verified contacts, damage and resource cleanup with local assets.
