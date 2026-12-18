# Career cosmetic reveals

> **2026-12-18 · Archived** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Archived the old bolt-on reveals. The five hulls retain their own silhouette. Controls grant handling benefits, with steering animations on modeled panels.
>
> Owner files include `src/render/missile/fleet.ts`.

| Field | Value |
|---|---|
| Status | archived |
| Stage | 1 |
| Depends on | [Career](career.md), [Distance Run](arc-run.md), [Views](missile-view.md) |
| Owner files | `src/config/progression.ts`,  `src/render/missile/career-cosmetics.ts` (reveals, steering animation and breakaway), `src/render/missile/career-cosmetics.test.ts` (shipped GLB and fallback), `src/game/app.ts` (game state wiring) |

## 1. Purpose
Show the Controls track in the original Blender artwork while playing Distance Run. These are purely
decorative reveals. They cannot change simulation, collision, effects, course movement, or input.

## 2. Behaviour
1. Map Controls to art stages in `src/config/progression.ts` at levels 1, 14 and 28.
   Art level 0 hides both optional art layers and the underside trim, including on the pad.
   Level 1 restores the trim and shows a horizontal pair. Level 2 adds the
   vertical pair. Level 3 also shows the full wing artwork.
2. Use the original Blender triangle data, colours and materials. Split the four-piece diagonal
   artwork into two display-only index selections. Turn these copies an eighth turn to make a plus sign.
   Leave the source meshes, their transforms, and all files on disk intact.
3. Animate both horizontal pieces counterclockwise on pitch up as seen from the model's right
   side. Animate both vertical pieces counterclockwise on right yaw as seen from above.
   Reverse the animation for opposite commands. Each pair pivots in place at the middle
   of its artwork, up to 0.10 rad, without spinning around the body. Keep independent
   roll feedback on the wing layer up to 0.05 rad. Clamp each input to ±1. Neutral or
   missing input restores the rest pose immediately.
4. An undefined level or disposal restores each source layer to its former visibility. Reuse the same copies across runs, dispose only their custom geometry.
5. Missing named art on a fallback model makes the effect a no-op.
6. When the game supplies a damage age, show one piece breaking off the highest unlocked
   layer. At level 0, use the existing painted tip as a single group. At levels 1, 2 and 3
   use one horizontal, vertical or wing side respectively. Keep the opposite side and all other
   unlocked art in place. Reuse the same triangle data and materials without editing the GLB.
7. The loose piece starts at its original location. Over 1.1 seconds it arcs sideways and up,
   tumbles around its own centre, then shrinks away. The missing piece stays absent until reset.
   Use a local display animation driven directly by the supplied age, with no simulation changes.
   A paused age holds the same pose. Retry, exit and disposal must remove the loose piece.
   Cache the selections and dispose only the custom geometry. Capture the current pose on
   separation even on retry. The attached piece keeps responding to steering. Subsequent
   steering must leave the detached animation alone.

## 3. Interface
`createCareerCosmetics(root)` receives the view instance and returns `update(level, steering?, damageAgeS?)`
and `dispose()`. An undefined damage age means undamaged. The game owns this handle and disposes it before the underlying model.

## 4. Acceptance
- [x] On the shipped artwork, level 0 has no protruding trim, even on the pad.
- [x] All levels lose exactly one piece. Test selection, pause, disappearance, retry and cleanup.
- [x] After retry, reused pieces start in the current pose even when the steering direction has changed.
- [x] Check geometry partition, orientation and visibility of all four levels on the shipped GLB.
- [x] Verify both directions in each specified view on both halves of the shipped pairs.
- [x] Verify the midpoint stays in place, animation is limited to unlocked pieces and neutral resets.
- [x] After separation only the attached piece follows subsequent changes to steering.
- [x] Clearing the pose and disposal restore the original scene, including prehidden artwork.
- [x] Repeated switches reuse render data. Missing artwork is safe.

The tests load the shipped GLB through GLTFLoader, instantiate the normal view, compare the original
and display triangle indices, and verify that no shared resource is disposed by the career layer.

## Changelog
- 2026-12-12 — Map 40 Controls purchases to the existing four looks.
- 2026-12-12 — Animated each pair about its own centre. Verified the signed screen angle on both
  sides of each pair, movement after damage and the initial pose of a reused piece. All 14 tests passed.
- 2026-12-12 — Specified independent screen directions and fixed pivots for the two unlocked pairs.
- 2026-12-12 — Hid the starter trim and implemented one 1.1-second breakaway per damage event. Verified each selection, paused pose, retry and cleanup against the shipped artwork.
- 2026-12-12 — Specified a bare starter silhouette and one cosmetic breakaway per damage event.
- 2026-12-12 — Browser verified all three purchases in order, the changing silhouette and restoration on returning to Play.
- 2026-12-12 — implemented all three cosmetic reveals, reset, cleanup and real-asset tests.
- 2026-12-12 — specified career-only costume layers and bounded steering feedback.
