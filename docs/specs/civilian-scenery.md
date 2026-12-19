# Civilian scenery

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Environment](island-environment.md), [Course](target-course.md) |
| Owner files | `src/render/environment/{building-breakup,collapse-world,rubble-layer,packed-model}.ts`,  `src/config/civilian-sites.ts`, `src/sim/world/target-course.ts`, `src/sim/world/structure-contact{,.test}.ts`, `src/render/environment/scenery-impact{,.test}.ts`, `src/render/effects/rocket-effects.ts`, `public/assets/models/city.glb` (tower test), `src/game/app.ts`, `src/render/environment/{civilian-scenery,civilian-plots,rural-texture,rural-texture.test,civilian-scenery.test,road-surface,scatter,ground-cover,terrain-pebbles}.ts`, `assets-src/blender/build_civilian_01.py`, `public/assets/models/civilian-01.glb` |

## Scope

Distance Run gains settled valleys along the island from the opening kilometre to the far end. Keep eight villages, eight farms and eight wind farms at full local scale on the 14.8 km island. Preserve all 336 structures, counting each turbine and its rotor as one. Keep the first village 300 m west and 2,500 m ahead of the pad. Use 512 m terrain lookup cells so neighboring farm and village clearings stay distinct. Mix slate and clay tiled farmhouses with village clock towers, grain stores and working wind farms. Place these visual landmarks on dry ground clear of existing course sites and roads. Use the current [road and terrain plan](island-environment.md).

## Rendering

### Texture delivery during flight

The first visible rural draw must not decode eight compressed scans in a single render pass. Decode village walls and road detail ahead of assignment using the browser bitmap API, preserve linear data and road orientation and release image memory with its owning texture. Admit one detail map at a time outside an active flight. Geometry, base paint and contacts remain available while detail is deferred. Retain the image fallback for unavailable or rejected bitmap decoding. A disposed village must never receive a texture.

- Join each cluster with a winding paved approach, access lanes and gravel yards. Vary the lane layout by district and taper the approaches to gravel turnarounds. Clip the ground surfaces to the heightfield triangles using the existing road builder. Reserve the occupied plots from tree, grass and rock scatter only in Distance Run.
- Borrow the [scene asphalt colour map](course-art.md) for paved lanes. Keep the village fallback colour until the map loads, keep normal and packed roughness maps local and avoid updating closed materials on late delivery.
- Author the architecture and spinning turbine blades in headless Blender. Load a single local vertex-painted GLB on first need. Batch repeated forms using [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and update only visible rotors following the [dynamic instancing example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_instancing_dynamic.html).
- Use 24 districts. Build at most one new district per frame, nearest first. Generate its two ground meshes and model batches only when within 3.8 km in three dimensions, then hide the district outside that radius. Hide everything when inactive and release all resources, including models loaded after disposal. Missing optional art must leave flight usable.

## Contact and damage

Use the same district layout for rendering and swept box contact in the large authored world.
Cull districts outside the segment bounds expanded by 300 m. Ignore spinning blades and
decorative props. End the flight as a ground contact with no building reward or clear.
Use these game boxes (width × height × depth) in metres, aligned to the authored yaw.
Place the base at ground level. Trees are visual reactions only, since density varies by device.

| Model | Game box |
|---|---|
| Barn | 22 × 12 × 14 |
| ClayHouse | 18 × 13 × 12 |
| ClockTower | 12 × 39 × 10 |
| Cottage | 12 × 10 × 10 |
| Farmhouse | 20 × 13 × 12 |
| GrainStore | 20 × 17 × 16 |
| Manor | 18 × 17 × 12 |
| Shop | 14 × 13 × 12 |
| SlateHouse | 14 × 13 × 12 |
| Turbine mast | 6 × 88 × 6 |

On ground contact, temporarily animate visibly loaded instances inside the [effects](rocket-effects.md)
radius. Leave distant scenery unchanged. Tumble stones and cars, bend lamps,
rails and poles, drop damaged wires and tilt wind turbine blades with their masts.
Allow the city to provide local boxes for building and prop instances. Test contact
against the full height and oriented footprint, including high floors. Collapse
the whole structure on a direct wall hit, a strong blast, a sufficiently
wide blast or a safehouse hit. Local roof and perimeter damage can leave
supported portions standing. Split the nearest facades with plane cuts while
interpolating UVs, normals and colour. Keep trim attached to the parent bay.
Preserve section size during rotation, descent, rebound and sliding.

Limit detailed cuts to eight structures and approximately 144,000 expanded
vertices. Model farther structures as solid wall sections, floor slabs and chips
in a shared instanced draw. Tilt trees and masts about their roots, attach the
rotor to its falling mast and flatten the grass. Stop updates at 2.92 effect
seconds, freeze on pause and release temporary geometry on retry. Restore
undamaged scenery unless a streaming refill owns it. Apply [saved building
damage](building-damage.md) to every affected structure. Empty lots retain
slabs and fractured facades. Partial ruins retain the surviving walls.

### Fallen trees

Owner files include `src/render/environment/tree-strikes.ts`, `scenery-impact{,.test}.ts`, `civilian-scenery{,.test}.ts`, `city-gardens{,.test}.ts` and `scatter{,.test}.ts`.

Keep every struck tree down at its original root for the selected career or practice history. Use the first blast reaching that root in three dimensions to determine the fall direction. Apply this to every part, including distant cards, village gardens and city parks. Reapply on model delivery, camera compaction and streaming, even when the live animation has ended. Restoring a previous history must restore the exact original transforms. Do no forest scans on unchanged frames.

Index strikes by 128 m square and test the root against the spherical reach. Rotate outward through 90° about the root. Use the existing 1.26 s impact clock with a delay of up to 20% proportional to distance, then accelerate over the remaining 80%. Expand the mesh culling sphere to include the whole arc when a tree falls. Retain wind padding and avoid recomputing culling bounds on every animation frame.

Test a translated district, overlapping strikes, isolated histories, a late park and woodland detail changes. Compare the saved pose with the end of the live fall.

### Fracture model

[Physika](https://github.com/voyager-so/physika#readme) informed the grouping
of bonded sections, loss of vertical support and separate smaller fragments.
The game uses a runtime implementation with the official
[Rapier JavaScript bindings](https://github.com/dimforge/rapier.js) pinned
to 0.12.0. Load the bundled WebAssembly asynchronously. In the nearest detailed
building, simulate up to 96 large sections against one another and a local floor
with friction, restitution, angular velocity and continuous collision detection.
Use 60 Hz steps and accelerated scene gravity to fit tall falls into the shot.
Additional sections, settled saves and impacts before WebAssembly is ready use
analytical trajectories and oriented box support heights. Adjacent buildings
have separate collision spaces. This approximates support failure without
a structural solver, terrain mesh collisions or offline caches.

## Asset workflow

Run `blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_civilian_01.py` with Blender 5.3. This reuses the local course mesh authoring helpers. The six meshes are ClayHouse, SlateHouse, ClockTower, GrainStore, Turbine and Rotor. Rotor uses a hub at local height 84 m and a 5 m forward offset. The GLB is 149,524 bytes.

## Acceptance

Check authored placement against the real Distance terrain and routes, five-metre foundation depth, surface conformity, model names, motion, distance gating and teardown. Keep the existing road tests passing.

## 12 km course

Keep all 336 rural structures across the relocated plots. Blend the ground outside each foundation into the hillside and preserve the native grid along approaches. See [city grading](city-sites.md) and [terrain detail](terrain-lod.md). Level each plot on the derived terrain and place the West village tower on a rise so its roof clears the ridge from the launch pad. Leave the shield and final approach free of civilian buildings.

## Changelog

- 2026-12-19 — Scheduled the eight village and road map decodes one at a time outside flight. Preserved road orientation, missing bitmap fallback, geometry and contacts.

- 2026-12-19 — Shared lane colour with course and city roads. Verified late map delivery, separate scenes, early material disposal and a single final release in `civilian-scenery.test.ts`. See [road measurements](course-art.md#changelog).

- 2026-12-19 — Verified the terrain blend on all rural plots, road contact and the opening tower view. Owners include `src/sim/world/{settled-terrain,city-sites.test}.ts`.

- 2026-12-18 — Keep all 336 rural structures across the relocated plots.

- 2026-12-18 — Repositioned eight villages, eight wind farms and eight farms. Checked 336 structures for dry ground, suitable slopes and clearance from the course.

- Implemented persistent fallen trees for streamed woodland, villages and city parks. Verified the first fall direction, culling bounds, exact restoration, delayed model delivery and near/far swaps, including the farm at (−660, 49100).

- 2026-12-18 — Preserve damage and rubble across retries. Share outbuilding placement with the damage records and preserve supported walls on small buildings.

- 2026-12-18 — Replaced flattening with rigid sections, solid interior slabs and bounded collision physics. Checked the five settled safehouse meshes in a local smoke run.

- 2026-12-18 — Implemented city and village damage and nearest-first loading. Checked the exported tower budget, low and high roof hits, blade attachment, prop and rock reactions, restoration and one district per update.

- 2026-12-18 — Specified city and village prop reactions and bounded partial or complete breakup.

- 2026-12-18 — Shared one layout for contact and rendering. Verified transient structure breakup, texture reuse, outward tree fall, grass flattening, batch refills and cleanup.

- 2026-12-18 — Specified building contact, temporary damage and vegetation reactions.

- 2026-12-13 · Added villages, farmyards and wind farms with curved roads, gravel turnarounds and spinning rotors. Checked rendered GLB in Blender and adjusted placement to avoid steep slopes.

## Additional damage coverage

Owner files: `src/render/environment/verge.ts`, `course-view.ts` and adjacent tests. Include the launch verge and shoreline gravel and plants in the local reaction. Show incidental damage to nearby course props while a ground burst is visible. Vehicle and radar props should topple or vanish and buildings should use the breakup already prepared for the mission. This reaction never pays or clears a second objective. Reset with the workshop. Roads and lawns receive the terrain-following scar.

- 2026-12-18 — Verified shoreline and launch vegetation and gravel tags, temporary damage to neighbouring objectives, and restoration on returning to the workshop. Role-specific reactions are visual. Soil and pavement are marked on the shared surface patch and do not change collision height. Individual road slabs, the launcher and terrain are outside the fragment system.
