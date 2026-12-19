# Distance Run course art

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Asset pipeline](asset-pipeline.md) |
| Owner files | `src/render/environment/collapse-world.ts`,  `assets-src/blender/build_course_01.py`, `assets-src/blender/course_vehicles.py`, `assets-src/blender/course_aircraft.py`, `assets-src/blender/course_sites.py`, `assets-src/blender/course_maintenance.py`, `public/assets/models/course-01.glb`, `src/render/environment/course-models.asset.test.ts`, `src/render/environment/course-view.ts`, `src/render/environment/airfield-view.ts`, `src/config/airfield.ts`, `src/render/environment/course-view.test.ts`, `src/render/environment/road-surface.ts`, `src/render/environment/building-breakup.ts` |

## 1. Intent

Give each fictional Distance Run landmark a detailed exterior. Use muted weathered
paint, contrasting glass, warm concrete, panel edges, joints and natural shadows.
Remove bullseyes and bright toy liveries. Use restrained accents on lamps and signs.
All objects are static Blender art. Road vehicles reuse the same mesh, with motion
controlled by the game. There are no people or working weapon systems.

## 2. Export contract

Build the scene in Blender 5.3 from the repository root.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_course_01.py
```

Export one GLB with eleven independently placeable root meshes. Apply transforms and
use metres, +Y up and +Z forward. The origin is the ground contact under each
landmark. The airfield origin is under the hangar. Place the parked jets independently
in the hangar's frame at (-18, 0.1, 5) and (18, 0.1, 5).

| Root | Approximate envelope in metres (width × height × depth) | Visual cues |
|---|---|---|
| Tank | 5 × 3.5 × 13.5 | Tracked silhouette and weathered finish |
| Radar | 18 × 19 × 16 | Curved dish and pedestal |
| Barracks | 94 × 12 × 72 | Central 36 × 22 hall, huts, fenced yard and gate |
| Hangar | 570 × 26 × 170 | Open 78 × 48 shed with partly retracted roof, apron, taxi markings and runway at Z = 112 |
| RunwayExtension | 1,100 × 0.1 × 170 | Two outer runway sections, approach markings, taxiways and aprons |
| Maintenance | 78 × 24 × 48 | Separate service shed with doors facing +Z |
| JetA, JetB | 15 × 6 × 22 each | Two subdued finishes, visible from above and through the opening |
| DefenceSystem | 16 × 10 × 16 | Static installation |
| DefenceBattery | 30 × 9 × 26 | Cluster of static props |
| Truck | 3.2 × 3.9 × 10.8 | Canvas-backed road vehicle |

Keep Hangar inside X ±285 and Z −30…140 for independent fortress reuse. Its
central runway section retains edge and centre paint. In the campaign, place
RunwayExtension at the same origin and orientation. Join both ends at X ±285
without steps. Place the only thresholds and reciprocal 09/27 markings near
X ±550. Continue the centreline across both joins. Connect the runway to the
two paved aprons at X ±410 with curved guidance lines and holding bars.
Place Maintenance at (410, 0, 0) in this frame. Its open centre fits a separate
JetB at (410, 0.1, 5). Keep all aircraft independent of the buildings.
Use one shared opaque vertex-colour material. No downloads, textures, lights,
cameras or animation clips. Allow 15% size tolerance. Aim for 6,000 triangles per
root and stay under 11,000 for each root and 5 MB for the complete GLB. Retain
the existing placement origins. Add shed cladding, structural seams, door frames,
glazing, lamp fittings, segmented aprons, roads, fences and gate detailing.

## 3. Course renderer

The campaign displays RunwayExtension and Hangar on the same foundation. The extension is pavement, retained at every damage state. The second objective uses Maintenance on the eastern apron. Use `parkedJets` from `src/config/airfield.ts` to draw the two aircraft in the main building and a third in the maintenance bay. Reuse the library, with a separate local fracture for each plane. The hangars take damage independently. A full clear leaves the aircraft as wreckage together with the rest of the building. A replay rewind restores each intact jet and any pre-existing damage.

Use the [staged collapse](signature-collapse.md) for both radar objectives and the two shed designs. Preparation runs incrementally before the shot. Keep the runway markings and thresholds together with their paving. The army compound and finale retain their existing presentation.

The central spine separates the two open hangar bays. Keep both bays visible from
above. Use the same fixed site coordinates and forward direction as
the [course](target-course.md). The valley and ridge roads run from their respective
truck starts to the existing gate. Use the route's heading and pitch to orient the
vehicle's +Z axis along the road. A short lead-in supports the rear wheels at spawn.
Render open indexed strips. Start with 16 m including shoulders and taper the two
roads into adjacent 6 m lanes over the last 180 m. Together they meet the 12 m
entry at the south side of the barracks. Align the centre paint across the join.
Keep the inner shoulders touching without a gap or overlapping surfaces where
the road branches join the driveway.
Use a shared generated asphalt texture with aggregate shoulders, wheel wear, pale
edges and dashed centre paint. Keep one draw per approach and no separate decals.
Load `lane-color.webp` once per scene while any course, district or village road uses it.
Keep separate road materials with independent wet shading, offsets and roughness.
Retain sRGB colour, vertical repeat and 2× anisotropy. Release the map only with the
last material, including when layers close during loading. A new scene owns its own map.
Sample the centre and edges of each row. Split crossing triangles along terrain cell
edges and diagonals to keep all pavement 0.12 m above the visible ground on slopes.

Load the GLB once when Distance Run first becomes active. Reuse its geometry and
material across instances. Hide scenery beyond 2,200 m from the focus, adding
the airfield half-width for the shared runway. Cull roads by the distance to the route and
trucks by their parked positions. At the gate both roads remain visible even
if the trucks are still far away or have been cleared.
Hide collected props on every subsequent run while their IDs remain completed.
On a fresh non-building hit, keep the original model intact until the secondary
flash, then fracture it into rigid pieces and retain the wreck during the shot. Retire the marker and
collision immediately. Remove untextured loading marks immediately as well.
Keep roads, the surrounding airfield and the rest of the base visible through impact.
Any aircraft still on the list must remain visible independently. Hide everything in
Play. Four faded concrete corner marks outline each site while models load. Keep
the centre clear and avoid bright colours or bullseyes. Retain the outline if
an asset is missing. Releasing the view also disposes any late arrival and each
shared resource exactly once.

### 3.1 Building breakup

An impact on the central hall or aircraft shed starts a single animated collapse
from the visible contact. Use the original Blender walls, glazing, roof and
support surfaces. Include outbuildings and towers in the collapse. Preserve the paving,
lane paint and runway. Subdivide long faces, group nearby fragments together and
rotate them as they scatter. Let heavier pieces drop near the footprint and
lighter material travel farther. Tilt large panels onto their sides, scorch
the fallen materials and leave a low, dense heap inside each footprint.
Settle debris on the paving before the
3.06 seconds of effect time end. The [impact effect](rocket-effects.md)
provides the accompanying smoke, flash and dust.

Use the shared effects clock. Freezing the clock freezes the collapse. Restore
saved Barracks, Hangar and Headquarters damage from `target:<id>` independently
of completion. Rebuild settled debris using the stored world contact, radius,
power and partial or full collapse flag. A later hit starts from this damaged
shape. Keep completely collapsed buildings settled. A completed site without
a damage record still starts with rubble. Restore intact artwork only when
neither completion nor damage applies. A late model uses the current effect age.
Use the same [rigid fracture sections](civilian-scenery.md#fracture-model) for military structures and vehicles. Render each altered model in one draw. Reuse its geometry, stop writing buffers
when settled and release the geometry with the rest of the course.
Prepare each building a few hundred triangles per frame while it is in view.
Pause preparation when the course is hidden, paused or distant. Finish any
remaining work on first contact so a late asset cannot stall the animation.
Disposing the view must also discard partial work.

The [Three.js fracture example](https://threejs.org/examples/physics_ammo_break.html)
uses a [convex mesh breaker](https://threejs.org/docs/pages/ConvexObjectBreaker.html).
Our combined sites include openings and detached structures. Partition the
exported surfaces and update a single geometry to keep those details intact
while Rapier handles the largest moving pieces.

### 3.2 Headquarters

Assemble a single game mesh from copies of the vertex-painted Barracks and Radar.
Use the fortified perimeter of the original yard and a taller central keep with
a rooftop scanner. No new downloads. Combine local geometry with
[BufferGeometryUtils](https://threejs.org/docs/pages/module-BufferGeometryUtils.html)
and keep the shared material. The main contact volume is 78 × 26 × 48 game metres.
Use a separate 41 × 25 m half-footprint for breakup without reserved aircraft bays,
preserving outside walls and foreground pavement.

### 3.3 Five-tank reaction

Status — implemented and tested with the shipped meshes. Owners — `src/render/environment/course-view.ts` and `src/render/environment/course-view.test.ts`.

For mission 21 (ID 42), start the struck tank's breakup at the existing secondary flash. Stagger the others outward from the resolved contact tank by 0.16 effect seconds per 32 m gap. Vary each breakup origin toward the contact side. Sample fragment positions analytically from impact age so pause, rewind and direct replay seeks preserve the same motion. Keep the five vehicles as a single objective with one reward, secondary flash and debris cue. Preserve the road, spacing, movement, saved IDs and ordinary single-tank animation.

## 4. Acceptance

- [x] Checked both runway joins, outer thresholds, taxiways and independent maintenance geometry.
  Reimported the GLB in Blender 5.3.1 and verified all three aircraft from overhead.

- [x] Verify a distinct fortress silhouette, shared palette and intact source meshes.

- [x] Verified open road ends, sloped pavement, terrain triangle boundaries,
  vehicle position and pitch, gate alignment, independent visibility and disposal.
  Checked both inner edges with raycasts through the merge. On the production
  island, the two road meshes contain 2,002 and 10,590 triangles. Their centres
  follow the terrain within 0.05 mm of the specified offset. All face upward.
- [x] Checked all eleven independent ground origins, revised proportions and muted finishes.
  The updated GLB contains 67,625 triangles across eleven draws and uses 4,282,192 bytes.
  Every mesh has fewer than 11,000 triangles and shares the same vertex-colour material.
- [x] Tested both parked models' fit, open overhead views and the central divider with raycasts.
- [x] Reimported the GLB into Blender and reviewed all silhouettes, liveries and the shared airfield.
- [x] Tested road continuity, lazy loading, motion, visibility, culling, impact, failure and disposal.
- [x] Tested flash timing on all eight standalone props, saved completions,
  practice reset, pause, late loading, partial preparation and disposal.
- [x] Tested collapse of both Blender buildings with the original asset.
  Check low rubble, collapsed outbuildings, pavement, runway and parked aircraft
  after settling. The expanded fracture mesh including outbuildings stays under
  65,536 vertices for each Barracks or Hangar first hit and uses one draw.
- [x] Tested saved partial and full damage, secondary impacts, disposal and
  restoration without a recorded objective clear across all three structures.

## Changelog

- Staggered the column breakup from the struck tank. Tests check middle and rear contacts, distinct fragment paths on opposite sides, pause and a replay seek.

- 2026-12-19 — Shared three airfield aircraft between the course layout and its [briefing films](airfield-films.md). Preserved individual plane wrecks through partial damage.

- 2026-12-19 — Added separate campaign runway extensions and a maintenance shed.
  The old GLB failed six checks. All 25 asset tests passed after the new export.

- 2026-12-19 — Shared the asphalt colour map through the lifetime of the scene's road materials. The three-layer fixture in `src/render/environment/civilian-scenery.test.ts` counted three `TextureLoader.load` calls for lane colour before sharing and one afterward. The count measures loader calls, independent of browser caching.

- 2026-12-18 — Restored saved building damage in the course view. Repeat hits
  fracture the remaining walls. Updated tests for the expanded set of moving
  structures, vehicle wreckage and city-owned Safehouse meshes.

- 2026-12-18 — Added physical collision and rotation for broad sections and kept the wreckage of vehicles and equipment visible through the impact shot.

- 2026-12-18 — Retained both roads with fixed truck positions and independent road culling.

- 2026-12-18 — Built a dedicated headquarters from the shared Blender palette. Tested the roof profile, breakup, reset and disposal.

- 2026-12-18 — Specified a fortified Headquarters model using original course meshes.
- 2026-12-13 — Replaced the road loops with open, marked roads to the gate.
  Matched the terrain triangulation, aligned the inner shoulders through the
  merge and oriented traffic to the grade. All 33 rendering and asset tests passed.
- 2026-12-13 — Specified two open approaches merging at the original gate,
  terrain tracking and independent culling for roads and vehicles.
- 2026-12-13 — Added impact timing for disappearing props and animated the
  central buildings into scattered, darkened rubble. Kept nearby scenery
  intact. Split preparation into 256-triangle batches. All 31 focused
  course rendering and asset tests passed.
- 2026-12-13 — Specified course completion visibility and building breakup.
- 2026-12-13 — Replaced the loading and offline bullseye with muted corner paint.
  Tested the centre opening, corner placement and colour after a failed load.

- 2026-12-13 — Reworked all nine silhouettes and finishes. Added a gated courtyard,
  three-storey barracks, service buildings, hangar framing and segmented apron.
  Verified geometry, colours, scale, aircraft clearance, rendering and lifecycle in
  24 tests. Reimported the final GLB for a daylight review in Blender.

- 2026-12-13 — Shipped original Blender meshes, two marked road loops and a shared course view.
  Verified the export and rendering lifecycle with 15 focused tests.
- 2026-12-13 — Added the course view, hangar divider and road rendering contract.
- 2026-12-13 — Specified visual landmarks and the shared airfield layout.
