# Distance Run target course

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Course art](course-art.md), [Career](career.md), [Distance Run](arc-run.md), [HUD](hud.md) |
| Owner files | `src/game/{campaign-save,campaign-save.test,map-migration.test}.ts`, `src/sim/world/{command-posts,city-sites}.test.ts`, `src/config/{airfield,target-course,campaign-regions,campaign-regions.test}.ts`, `src/game/campaign-pacing.test.ts`, `src/sim/world/{course-roads,target-course,target-course.test,distance-world,island-world}.ts`, `src/sim/arc-run.ts`, `src/render/environment/{course-view,airfield-view,road-surface,course-view.test}.ts`, `src/render/camera/{course-marker,course-marker.test}.ts`, `src/game/{arc-session,app,career,career.test,island-01.asset.test}.ts`, `src/render/environment/building-breakup.ts`, `src/render/effects/course-impact.test.ts`, `src/game/distance-goals.test.tsx`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.tsx`, `src/ui/course-view.fixture.ts`, `src/ui/screens/target-list.{tsx,css}`, `src/ui/hud/target-marker.{tsx,css,test.tsx}` |

## Course

One active objective at a time. The next uncleared entry in the following order
becomes active. Keep all active IDs stable. Drop retired IDs when reading old saves. Map revision 5 translates known building damage and tree strikes on earlier maps, including reset backups.

Assign missions 1–4, 5–8, 9–12, 13–17 and 18–23 to Launch valley, Western approaches, Highland cities, Northern airfield and Fortress coast respectively. The region boundaries use stable start IDs.

Lead with the scout, tank, radar and valley truck. Follow with larger sites and commanders directing the army’s attack on our launch site.
The final base requires the fifth vehicle in career play and uses a dedicated Headquarters model with a 78 × 26 × 48 m game box. See [Last stand](last-stand.md) for its special completion rules. The 23 first-clear awards total $2,222. The last three require Sarmat. See [Endgame](endgame.md).
Coordinates are fictional game offsets on Island 01, measured in metres from the pad.

| Save ID | Objective | Model | East | North | First clear ($) |
|---|---|---|---:|---:|---:|
| 41 | Advance scout | Scout | 0 | 120 | 20 |
| 1 | Tank | Tank | -2 | 250 | 15 |
| 2 | Radar | Radar | 80 | 570 | 20 |
| 3 | Valley army truck | Truck | -280 | 1030 | 25 |
| 4 | Base barracks | Barracks | 480 | 1780 | 30 |
| 11 | Lt. Rusk · West village | Command | -393.06 | 2366 | 45 |
| 18 | Kilbrae relay | Radar | -1550 | 2800 | 50 |
| 12 | Westburn command center | Command | -1474 | 3444 | 55 |
| 13 | Eastbank signal exchange | Command | 1258 | 4040 | 60 |
| 37 | Director Nyra · Strathmore | Safehouse | 1582 | 5136 | 70 |
| 5 | Missile defence system | DefenceSystem | -510 | 5650 | 75 |
| 17 | Lochside research center | Command | -1366 | 5836 | 80 |
| 20 | Bracken headquarters | Command | 1302 | 6568 | 90 |
| 38 | Major Corvin · Dunrock | Safehouse | -1410 | 7226 | 100 |
| 7 | Airfield hangar | Hangar | 0 | 8000 | 110 |
| 44 | Maintenance hangar | Hangar | 410 | 8000 | 112 |
| 24 | Northgate command center | Command | -1582 | 8444 | 115 |
| 39 | Prefect Soren · Glenhaven | Safehouse | 1626 | 8936 | 130 |
| 40 | General Veyr · Alderwick | Safehouse | 1582 | 9936 | 165 |
| 28 | Stonecross headquarters | Command | -1734 | 10222 | 180 |
| 42 | Voss’s tank column | Tank ×5 | 650 | 10455 | 200 |
| 43 | Iron Gate army base | Barracks compound | 650 | 10820 | 225 |
| 30 | Marshal Voss’s base | Headquarters | 0 | 12000 | 250 |

Use a shared layout for the rendered scenery, indicators and game collisions. Locally
level the Distance Run grid at the sites, including under the whole first prop.
Keep the first two sites at pad height where the shared grid overlaps. Keep
later slope transitions clear of both sites. Keep Play, the pad,
sea and shore intact.
Keep plant and stone placement clear of buildings, runway and the marked road.

Grade a single level runway covering X ±550 and Z −40 to +140, plus a clearance margin, relative to site 7. Place mission 16 (ID 44, Maintenance briefing) on the same surface. Use the shared Hangar model category for effects, with a 78 × 24 × 48 maintenance shed. Both doors face +Z. Site 7 has two bays with JetA at X −18 and JetB at X +18. Site 44 has a single centred JetB. All three aircraft sit at local Y 0.1 and Z 5. Sweep aircraft, side walls, door frames and rear walls as part of the parent objective. Keep door openings and the original open roof bays passable. Catch crossings through the maintenance roof. Empty runway pavement grants no direct hit. Once reduced to rubble, both sites use only their low remaining footprint. A descending flight cannot strike an absent truss, roof or jet.
End the Dunrock road grade before the western runway edge. Keep the final link level as it meets the apron. The maintenance shed's central roof slot and rear service opening remain passable above the aircraft and below the crane.
When only one parked aircraft is destroyed, use its [saved wreck](building-damage.md) for low contact. Keep the untouched bay and its aircraft active.
The [scout](scout.md) and [valley truck](truck-motion.md) move with flight time.
The paved approach continues to the existing barracks. Markers, scenery,
replay and contacts share the same pose at each instant. Clearing a truck
leaves its road in place. After Stonecross the moving column uses its own straight road from Iron Gate. No units raid the launcher.
Load shared Blender assets on demand. Cull distant art, retaining the selected marker.
These are inert props, with no detection, targeting assistance or combat simulation.

Use open [Catmull–Rom curves](https://threejs.org/docs/pages/CatmullRomCurve3.html)
and [distance sampling](https://threejs.org/docs/pages/Curve.html) from the existing
Three.js dependency. Cache rows once per island. Keep an 8 m lead-in under the
rear wheels. Narrow the final 180 m to a 6 m lane at the base's
12 m entrance. End the road at the edge of the apron. Use a spatial index for plant clearance.

Results and replay never reactivate an impact. Render only the completed list once the impact sequence has finished. Show the original course state during playback.

## Play and rewards

Show the active objective, its range and reward. Show a projected marker, an arrow for
off-screen locations and a live distance in the selected units. Use game hitboxes swept over each step so fast motion cannot skip
small props. Leave the hangar bays open.
End the run on the first contact. Direct contact normally clears the prop, subject to the finale and [regional rules](campaign-playability.md).
On ground contact, the Radius track also accepts the closest active target whose
current centre is within the unlocked game radius, measured in three dimensions.
Bracken (20) and Alderwick (40) require direct contact. At Westburn (12), mark the nearest eligible standing building in blue if available. A new collapse of that building denies the clear and target bonus. Keep career distance pay and damage, then select a surviving landmark on retry. Practice uses its own history.
Impact upgrades are specified in [Career](career.md). Play the existing impact sequence before showing
the item name, distance pay, target pay, total and plain-text flight peaks.
Limit the target bonus to one per completed flight. Misses and interrupted flights
still earn the normal distance pay. They earn no target bonus.

On contact play the rocket burst and a separate prop burst. Break the main building
into scattering rubble at the barracks, hangar and Headquarters. Leave neighbouring props playable.
Keep the completed name in results. Remove its ID from the list, marker, visible
intact props and future collisions. Select the first remaining entry in order. After all 23, show “All targets cleared” and keep flying available.
Save cleared IDs with the wallet. Confirming a garage reset reopens every target,
selects the advance scout and makes each first-clear bonus available once again. Undo
restores the prior clears and selects the first remaining target. Clear stale
markers and contact effects after either action. Practice starts
with an independent full list and forgets its clears on leaving practice.
Old non-sequential clears remain credited. Always return to the
first uncleared site after practice without replaying an award.

## Checks

The simulation includes [the five commander sites](ground-campaign.md). A human playthrough of all 23 remains open.

- [x] Place all 23 sites on dry land and leave the source terrain unchanged.
- [x] Verify live contact and near misses at baseline and with Radius.
- [x] Preserve the original roads, first prop, runway and hangar bay checks.
- [x] Check the 60 Hz island simulation without a paid reward. The five vehicle caps
  should each support range for at least the 350 m, 1.06 km, 3 km, 7 km and
  12 km milestones respectively. This checks the game distance scale only.
- [x] Fly the opening sequence at 60 Hz with a test-only virtual stick and finite fuel. Check every marker’s moving or static contact volume separately. Keep obstructed approaches playable by clearing buildings over multiple launches. Verify that a collapsed lot leaves rubble and that a later flight can pass above it.
- [x] Check the [campaign clock](campaign-pacing.md) with four vehicle purchases and both reward paths.

## 12 km course

Use the 4× island, a 10,400 m launch Z and 23 distinct objectives in strictly increasing launch range. Follow the scout, tank and radar with one delivery truck, its barracks, Rusk’s village tower and a more distant radar. Visit each of eleven cities once. Expand the districts with staggered outer blocks and link their avenues by paved roads. Keep the last kilometre around the fortress clear and level its inner 900 m. Carry matching scars from earlier maps into revision 5, including the moved barracks.

## Changelog

- 2026-12-19 — Added low collision for previously destroyed aircraft and hangars. Checked open approaches, roof openings, clear IDs and two separate partial strikes.

- 2026-12-19 — Added mission 16 at the maintenance hangar and kept the previous save IDs. Revision 6 preserves progression for earlier careers already past Northgate. Extended the level runway and adjusted the Dunrock approach. Verified aircraft hits, passable openings and swept roof contacts.

- Added the five-tank column and Iron Gate, moved the early truck and barracks, removed Northgate protection and updated save migration.

- 2026-12-19 — Grouped missions by region and recorded exceptions to direct and area credit.

- 2026-12-18 — Verified 20 ascending ranges, one objective per city, 14 road links and revision 4 migration.

- 2026-12-18 — Reduced the course to 30 objectives. The first seven are small targets. Retired ten repeat missions, moved the Marshal’s base to 20 km and verified all 30 contact boxes on dry land.

- 2026-12-18 — Moved the finale to 30 km, reassigned repeated patrols and relays, and retired the Citadel relay after timing the longer route. The 40-stop course has 23 objectives across all 11 cities. Four standalone garrisons remain. Confirmed obstacle removal, rubble-height markers and the new briefings.

- 2026-12-18 — Verified all 41 active markers in sequence with finite fuel. Checked four moving trucks, saved command building rubble, the scout opening and the command interior after a tank clear.

- 2026-12-18 — Cleared all 35 stationary objectives at 60 Hz and checked unchanged truck markers, road surfaces and swept contacts.

- 2026-12-18 — Parked both road objectives at their original starts and retained their routes as scenery.

- 2026-12-18 — Verified 35 awarded IDs in order with finite fuel and defence waves. Replayed the five new city objectives on a completed 30-site save without duplicate payment.

- 2026-12-18 — Added five parked vehicles, IDs 31–35, one after each city objective. Keep prior clears, including ID 30, on existing saves.

- 2026-12-18 — Verified all 30 clears on the city course with defence waves and finite fuel.

- 2026-12-18 — Set five objectives inside [city districts](city-sites.md). Keep the original save IDs, locations, models, order and awards.

- 2026-12-18 — Verified all sites, splash positions, unchanged island landmarks and 60 Hz distance milestones.

- 2026-12-18 — Moved two new relay pads away from the original foothill and western shoulder, preserving their rounded ranges.

- 2026-12-18 — Require the last vehicle at the dedicated headquarters.

- 2026-12-18 — Specified the 30-site sequence, ground splash and 60 km finale.

- 2026-12-13 — Halved first-clear payouts for 5–10 and tested the full $298,380 total. Completed scenery stays cleared when returning from replay.
- 2026-12-13 — Confirmed that reset reopens all ten sites with the tank selected.
  Checked the live rewards and the previous remaining list after reload and undo.
- 2026-12-13 — Halved the five rewards from the ridge truck through the final site.
- 2026-12-13 — Verified the closer tank, all ten revised rewards and road traffic on both routes.
- 2026-12-13 — Specified the 350 m tank, tripled target rewards and two open
  approaches to the existing barracks gate.
- 2026-12-13 — Implemented the new distances, one-time awards and independent practice.
  The Island 01 test earned distance money alone on 244, 304 and 368 m runs.
  The fourth run cleared the 450 m site at 451 m. Other player inputs can yield
  different results. Checked all four corners of the tank after nearby site grading.
  WebGPU showed the prop through the first flash and intact neighbours after breakup.
- 2026-12-13 — Specified longer distances, tenfold awards, separate effects and permanent career clears.
- 2026-12-13 — Kept target and daily bonus details alongside the shorter text summary.
- 2026-12-13 — Integrated the ten sites, graded roads, garage list, HUD and payouts.
  Updated contact areas and the projection test for the revised Blender silhouettes.
- 2026-12-13 — Specified the Distance Run course and payout rules.

## Advance scout and command posts — implemented

Owners include `src/config/target-course.ts`, `src/sim/world/{target-course,building-damage}.ts`, `src/game/{arc-session,career}.ts`, `src/render/environment/{course-view,city-view,civilian-scenery}.ts`, `scripts/runtime-delivery.ts` and related regression tests.

Start new careers with an armed runner (ID 41) at 120 m, worth $10. He runs toward the pad during flight. His marker, replay and hit position use the same clock. Give him a forgiving starter contact area. Show the tank next. Preserve existing clear IDs and rewards. Skip the introduction without pay on saves that already cleared the tank. Reset restores the runner and undo restores the prior course. Use the valley road and Rusk’s village clock tower. Westburn and Northgate each get an office objective. Use existing destructible buildings without duplicates. Show the village exterior for Rusk and the command room for the other three missions. Track the live marker and persist collapsed lots. See [campaign pacing](campaign-pacing.md) for the revised economy. Keep the original flight limits.

Keep the HUD marker clear of the small on-screen scout. Use a chevron just above his head within view and keep the existing edge arrow outside the frame.

## Compact campaign — implemented

Keep the 11 districts, 2,714 urban buildings and 336 rural structures at local scale. Preserve the actual building lots for command sites and persistent destruction. Buildings can obstruct an approach until players clear them on earlier attempts. Check contact volumes and persistent rubble separately from [campaign pacing](campaign-pacing.md).
