# Base defence animation

Status implemented and verified locally · Stage 1

Owner files include `src/render/environment/base-defence-view{,.test}.ts` and `src/game/app.ts`.

The game supplies the active objective, rocket position and recorded defence cue to `createBaseDefenceView` in `src/render/environment/base-defence-view.ts`. This visual effect has no influence on gameplay.

During the 2.4 second incoming cue, a clone of the fleet's Blender Grad climbs from the objective, arcs across the sky and closes on the player. Use a bright pulsing exhaust and a widening trail that stay legible over the terrain at long range. The effect must work without a loaded fleet.

For Low graphics, bring the animation inside the 3,600 m far plane early. Sweep from one side of the chase view to the other and show the side of the airframe during the crossing. Check the projected silhouette and trail span in a 720p chase view without bloom. Reuse the 14 sprites to trace earlier points on the curve. Preserve their positions and the missile orientation across the first frame of an evasion.

On evasion, freeze the incoming progress and supply a separate 0–1 flyby fraction over 0.6 seconds. Continue from the same point, pass to one side and disappear behind the player. Hide the entire effect for other phases, missing targets and completed flybys. Seeking must reconstruct the same shot without prior updates. Dispose only resources owned by the effect.

Run `node node_modules/vitest/vitest.mjs run src/render/environment/base-defence-view.test.ts` to check the shipped model, path, flyby, visibility and cleanup.

## Changelog

- Reused the normalized path over the longer incoming window. Checked the existing flyby and visibility tests.

- 2026-12-19 — Verified the arcing silhouette and bright exhaust in Chrome on Low graphics. Reuse one model and 14 sprites for the flight and recorded flyby.
