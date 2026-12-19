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

Render the staggered blocks with their own kerbs and crossings. Draw a textured, terrain-conforming strip for each link to the next city. Stream each link with its owning district. Use the [scene asphalt map](course-art.md) across all links and release the city's share when the city view closes.

Keep streamed groups attached so late garden batches and changes to tree damage can still reach them. Skip automatic world matrix traversal below hidden districts and hidden detail tiers. Re-enter with current transforms and damage. Reuse façade choices for an unchanged focus and blast radius, and pedestrian matrices for unchanged time and impact state. Allow damage, resets, moving walkers, active blasts and backwards replay seeks to update independently.

Draw the pavement and parks only in occupied blocks. Follow the individual street spans to avoid floating markings.

## Headquarters blackout

On a direct clear of the Bracken or Stonecross CityHQ, reserve the first detailed fracture for the matching Pinnacle instance. Carry its identity through partial damage. Keep splash hits, other towers, ordinary Command targets and already demolished lots on their existing paths.

Light the glazing in warm ivory (#ffeaab) on contact, including in daylight. Use one temporary unlit, depth-tested draw with a one-unit polygon offset toward the camera and no fog. Reuse the moving fracture positions. The two blue glazing colours have linear red below 0.2 and consecutive linear RGB channel increases over 0.025. Group their triangles by centroid into 42 four-metre floors below the crown at 168 m. Turn floors dark in order from roof to lobby, first at 0.15 s and last at 0.75 s. Let the exterior fall progressively behind that blackout from 0.25 to 0.85 s. Use the existing impact clock and retain rubble and the existing saved damage rules.

Check both authored targets, absence on splash, visible lower lights after upper lights go dark, full blackout before settlement, replay reconstruction, disposal and reset. Owners include `src/render/environment/{city-view,scenery-impact,settled-buildings,headquarters-lights,headquarters-lights.test}.ts`.

## Preparing tower damage

Reuse the plane cuts of each immutable city model, including distant artwork, across buildings, impacts, replay and settled rubble. Keep one normal layout per building model and a separate four-metre layout for the Pinnacle headquarters. Exclude already damaged geometry from this cache. Share only the unmodified source data, cut indices and cell bounds. Every hit keeps independent buffers, lighting, transforms, debris and physics.

Start after the city library arrives. Spread background preparation across active approach frames, stopping after 0.75 ms or three generator steps, whichever comes first. Yield between batches of 64 input triangles or 64 cell bounds. A step already in progress can finish. Do no background preparation while inactive or during impact. On early contact finish the required layout immediately and preserve the original swap times. Count the cut vertices before allocating private render buffers for secondary buildings. Keep the existing first-hit allowance, eight-building limit and 144,000-vertex budget.

Release layouts with the library. Check that warm direct hits, replay and saved rubble read no more source triangles. Check simultaneous copies, a partial repeat hit, early impact, frozen frames and disposal. Owner files include `src/render/environment/{city-view,city-fractures,city-fractures.test,fracture-layout,building-breakup,settled-buildings,scenery-impact}.ts`.

### Local CPU check

Node 24.22.3 loaded Bracken's authored lots and city GLB over level terrain. The test struck the headquarters at 48 m height, 80 m radius and power 2. Ten lots took damage. The new path used 250 approach updates before the first impact. The probe excluded browser rendering and Rapier and measured setup separately from motion.

| Operation | Before | With prepared layouts |
|---|---:|---:|
| First impact setup | 128.91 ms | 11.05 ms |
| First saved rubble rebuild | 146.42 ms | 20.24 ms |
| Repeat impact setup | 77.80 ms | 4.47 ms |
| Repeat saved rubble rebuild | 83.13 ms | 13.20 ms |

These are individual observations. The first animation update still took 12.23 ms. The 250 city updates had a 1.41 ms 95th percentile and a 2.51 ms peak. The complete set retained 23.2 MiB of numeric layout data plus object overhead. Checking the expanded vertex budget first reduced private vertex allocation from 314,817 to 130,029 with the same four detailed buildings and 369 slab instances. Checksums for final live and saved position, normal and colour arrays matched their respective baselines.

## Changelog

- 2026-12-19 — Implemented incremental preparation and reuse across impact, replay and saved rubble. Verified independent instances, early contact and disposal in `city-fractures.test.ts`.

- 2026-12-19 — Implemented the CityHQ blackout and [progressive collapse](signature-collapse.md). Tested both authored lots through live and replay effects. The top lit floor fell from 168 m to 84 m at 0.45 s, then all lights went out. Checked splash exclusion, partial damage, prior demolition, settled rubble, disposal and backward seeks.

- 2026-12-19 — Implemented visibility-aware matrix updates and reuse during stationary views. In `src/render/environment/city-view.test.ts`, ten hidden frames previously called `updateMatrixWorld` 30 times across the near tower, distant tower and streets. The same check now counts zero. Over ten frozen visible frames, the pedestrian matrix buffer version increment fell from ten to zero. Verified re-entry, damage restoration, impact and reverse playback.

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
