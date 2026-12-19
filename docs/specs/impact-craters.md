# Impact craters

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [terrain-lod](terrain-lod.md), [career](career.md) |
| Owner files | `src/sim/arc-run.ts`, `src/sim/world/{building-damage,craters}.ts`, `src/render/environment/{crater-geometry,crater-geometry.test,terrain-lod-mesh,terrain-material,island-environment}.ts`, `src/game/{arc-session,app,craters.test}.ts` |

## Behaviour and acceptance
- Use the active career or practice tree-strike history. Its saved records survive reload, clear on reset and return on undo. Use the latest 64 qualifying ground contacts. For new strikes store terrainContact from the actual collision path and exclude target or wall hits at any height. Ignore sea and contacts above the original terrain by more than 0.5 m. Air interceptions must not dig holes.
- Carve a bowl of radius 45% of blast reach, depth 28% of bowl radius capped at 32 m. Depth falls as the square of one minus squared normalized distance. Overlap takes the deepest surface. Keep the authored field immutable. Use the same profile for subsequent flight contact.
- Refine only touched terrain triangles, including at chunk boundaries and for impacts between grid points. Target edge length at most one quarter radius within the bowl. Darken exposed earth by up to 78%. Rebuild affected cached chunks on history changes and preserve scars through streaming and quality switches.
- Test small and large strikes, airborne exclusion, bounded history, contact, indexed and flat terrain and history replacement.

## Changelog
- 2026-12-19 — Distinguish surface contact from a direct hit at the foot of a wall.
- 2026-12-19 — Define saved ground deformation and local refinement.
