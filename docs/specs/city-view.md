# District rendering and street life

Status implemented · Stage 1

The pedestrian rules apply only to standalone play. Use `src/config/distribution.ts` to omit city walkers and their impact reactions in both CrazyGames builds, including replay and Sandbox. Keep buildings and street scenery.

Owner files: `src/render/environment/city-view.ts`, `src/render/environment/city-walkers.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/ui/screens/target-list.tsx`, `src/ui/screens/target-list.css`, `src/ui/app-shell/types.ts`, `scripts/runtime-delivery.ts` and adjacent tests.

## Acceptance

* Show all eleven authored districts in [city sites](city-sites.md) alongside existing villages. Use the same footprints for rendering, physical contact and local blast damage. Roads, crossing stripes and sidewalks share a surface batch. Load the Blender kit on approach, share its meshes and group repeated pieces by type. Hide far districts, use simpler distant facades and skip street life beyond close range. The pad never waits on a district.
* Pedestrians walk on pavements. At impact, nearby survivors flee and pedestrians inside the blast fall and disappear without graphic detail. No civilian marker, reward, score or save. Freeze casualties at impact time and restore street life on the next attempt. Breakage must remain visible until the end of the impact shot.
* Workshop targets provide a non-scoring preview of every district, including locked locations. Exiting the panel or starting a flight restores the vehicle view. Previews leave mission order, saves, purchases and flight mechanics alone.
* Use the supplied [Cinematic City](https://github.com/Prithvi-Web/cinematic-city-blender), [Building Tools](https://github.com/ranjian0/building_tools) and [CrowdMaster](https://github.com/johnroper100/CrowdMaster) as references for modular streets, facades and path-following crowds. Keep the runtime self-contained with original meshes and bounded local reactions.

* Match Safehouse targets to the existing apartment instance at the same coordinates. Replace both near and distant versions with settled rubble while completed, and restore them on reset. Keep the live collapse visible until the impact shot ends.

## Runtime

Request the packed city kit asynchronously within 7,400 m. Show one distant batch per building type within 5,200 m. Within 1,150 m switch to up to fifteen neighbourhoods with parks and street props. Use full geometry and shadows for building batches within 180 m of the flight or inside the impact area. Show walkers within 720 m. Use one 18-person pedestrian batch per district. Movement is deterministic per route and flight time. At contact, people within the local three-dimensional effect radius fall and disappear over 1.5 seconds. Survivors within the next 95 m move along the sidewalk for the remaining shot. The scene returns to its pre-impact state in the workshop. These are visual reactions without scoring or persistent simulation.

## 12 km course

Render the staggered blocks with their own kerbs and crossings. Draw a textured, terrain-conforming strip for each link to the next city. Stream each link with its owning district. Share the asphalt texture across all links and release it when the city view closes.

Draw the pavement and parks only in occupied blocks. Follow the individual street spans to avoid floating markings.

## Changelog

- 2026-12-19 — Verified the portal-only omission in Basic and Full. Retained street life in standalone.

- 2026-12-18 — Specified cutbacks for corner blocks and their surface batches.

- 2026-12-18 — Render the staggered blocks with their own kerbs and crossings.

- Implemented neighbourhood detail selection and independent far instance indices in `settled-buildings.ts`. Tested a direct Pinnacle strike, saved rubble at distance and restoration. Increased inspection distance in portrait and landscape and arranged the eleven destinations in a responsive grid.

- Plan near facade batches by neighbourhood. Keep one distant batch per building type and map each lot to its matching position there. Hold the previous damage and detail selection through the impact. Owner files include `src/render/environment/settled-buildings.ts`.

- Planned the expansion to eleven cities on eight by eight blocks. Keep the original lots, save keys and open approaches, add destructible 124 m and 180 m landmarks, extend the street surfaces and gardens, and fit the new skyline in workshop previews.

- 2026-12-18 — Matched all five safehouses to their city instances and checked cleared appearances.
- 2026-12-18 — Verified workshop selection, cleanup, failed loading, three detail changes and crowd response. Inspected the five districts in Chrome and corrected the portrait projection and depth precision.

- Planned district LOD, street life and workshop inspection.

## Inspection and streaming safeguards

Centre the portrait vehicle about one fifth down the frame. Give the district more room below the title in portrait, scale its viewing distance to the available width, and stream the new nearby skylines independently of launch readiness. Bound retries on a failed asset. Keep the campaign island resident when leaving the pad for the menu or garage so the same vegetation tiles, terrain and camera anchors can be reused. The developer benchmark retains its original island switch. End the live effects when moving into the workshop. Show [saved damage](building-damage.md) and settled masonry in district previews and subsequent flights at both levels of detail.

In the preview only, set a 12 m near clipping plane to avoid street and park interference at high viewpoints. Restore the original plane before all other views or replay.

- 2026-12-18 — Show saved building damage and slabs in the district selector, at both distances and in replay using the preflight map. Owner files include `src/render/environment/settled-buildings.ts` and `city-view.test.ts`.
