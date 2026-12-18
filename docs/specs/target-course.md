# Distance Run target course

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Course art](course-art.md), [Career](career.md), [Distance Run](arc-run.md), [HUD](hud.md) |
| Owner files | `src/config/target-course.ts`, `src/game/campaign-pacing.test.ts`, `src/sim/world/{course-roads,target-course,target-course.test,distance-world,island-world}.ts`, `src/sim/arc-run.ts`, `src/render/environment/{course-view,road-surface,course-view.test}.ts`, `src/render/camera/{course-marker,course-marker.test}.ts`, `src/game/{arc-session,app,career,career.test,island-01.asset.test}.ts`, `src/render/environment/building-breakup.ts`, `src/render/effects/course-impact.test.ts`, `src/game/distance-goals.test.tsx`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.tsx`, `src/ui/course-view.fixture.ts`, `src/ui/screens/target-list.{tsx,css}`, `src/ui/hud/target-marker.{tsx,css,test.tsx}` |

## Course

One active objective at a time. The next uncleared entry in the following order
becomes active. Keep all active IDs stable. Drop retired ID 29 when reading old saves. The two jets share the hangar floor.
The final base requires the fifth vehicle in career play and uses a dedicated Headquarters model with a 78 × 26 × 48 m game box. Total first-clear awards are $1,109,820.
Coordinates are fictional game offsets on Island 01, measured in metres from the pad.

| Save ID | Objective | Model | East | North | First clear ($) |
|---|---|---|---:|---:|---:|
| 41 | Advance scout | Scout | 0 | 120 | 90 |
| 1 | Tank | Tank | -2 | 350 | 180 |
| 11 | Lt. Rusk · West village | Command | -493.06 | 606 | 350 |
| 2 | Radar | Radar | 80 | 845 | 1350 |
| 3 | Valley army truck | Truck | -280 | 1120 | 6600 |
| 12 | Westburn command center | Command | -1374 | 744 | 3400 |
| 13 | Eastbank signal exchange | Command | 1608 | 440 | 4200 |
| 4 | Base barracks | Barracks | 725 | 2150 | 10500 |
| 14 | Slate command tower | Command | 112.55 | 3166 | 6100 |
| 15 | Hilltop garrison | Barracks | 1150 | 3325 | 7600 |
| 16 | Kilbrae patrol | Tank | -1650 | 4100 | 9400 |
| 31 | Kilbrae supply truck | Truck | -1690 | 4129 | 9600 |
| 36 | Kilbrae headquarters | Command | -1942 | 4032 | 9900 |
| 5 | Missile defence system | DefenceSystem | -1900 | 5300 | 18000 |
| 17 | Lochside research center | Command | -916 | 5586 | 13500 |
| 18 | Strathmore relay | Radar | -2400 | 7350 | 15800 |
| 32 | Strathmore tank | Tank | -2440 | 7379 | 16000 |
| 37 | Director Nyra · Strathmore | Safehouse | -2368 | 7186 | 16500 |
| 19 | Ridge guard | Tank | 4550 | 7500 | 18000 |
| 6 | Ridge army truck | Truck | 3950 | 9150 | 25500 |
| 20 | Bracken headquarters | Command | 902 | 11068 | 22500 |
| 21 | Lake outpost | Barracks | 4000 | 11600 | 25000 |
| 22 | Dunrock battery | DefenceBattery | -4250 | 12800 | 27500 |
| 33 | Dunrock guard | Tank | -4290 | 12829 | 28000 |
| 38 | Major Corvin · Dunrock | Safehouse | -4110 | 12676 | 28500 |
| 23 | Dunrock intelligence bureau | Command | -4542 | 12732 | 30500 |
| 7 | Airfield hangar | Hangar | -5600 | 17300 | 33750 |
| 8 | Parked fighter A | JetA | -5618 | 17295 | 56250 |
| 24 | Northgate command center | Command | -1132 | 16394 | 33000 |
| 9 | Parked fighter B | JetB | -5582 | 17295 | 56250 |
| 25 | Glenhaven garrison | Barracks | 6000 | 19100 | 41000 |
| 34 | Glenhaven supply truck | Truck | 6040 | 19129 | 41500 |
| 39 | Prefect Soren · Glenhaven | Safehouse | 6076 | 18936 | 42000 |
| 26 | Glenhaven research center | Command | 5752 | 18840 | 44500 |
| 27 | Alderwick gate | DefenceSystem | 6850 | 22900 | 48000 |
| 35 | Alderwick patrol | Tank | 6890 | 22929 | 48500 |
| 40 | General Veyr · Alderwick | Safehouse | 6882 | 22736 | 49000 |
| 28 | Stonecross headquarters | Command | 936 | 24372 | 51500 |
| 10 | Missile defence battery | DefenceBattery | 8400 | 27500 | 90000 |
| 30 | Marshal Voss’s base | Headquarters | 0 | 30000 | 120000 |

Use a shared layout for the rendered scenery, indicators and game collisions. Locally
level the Distance Run grid at the sites, including under the whole first prop.
Keep the first two sites at pad height where the shared grid overlaps. Keep
later slope transitions clear of both sites. Keep Play, the pad,
sea and shore intact.
Keep plant and stone placement clear of buildings, runway and the marked road.
The [scout](scout.md) and [four trucks](truck-motion.md) move with flight time.
Both paved approaches continue to the existing barracks. Markers, scenery,
replay and contacts share the same pose at each instant. Clearing a truck
leaves its road in place. [Occasional incoming units](campaign-flight.md) are separate.
Load shared Blender assets on demand. Cull distant art, retaining the selected marker.
These are inert props, with no detection, targeting assistance or combat simulation.

Use open [Catmull–Rom curves](https://threejs.org/docs/pages/CatmullRomCurve3.html)
and [distance sampling](https://threejs.org/docs/pages/Curve.html) from the existing
Three.js dependency. Cache rows once per island. Keep an 8 m lead-in under the
rear wheels. Narrow the final 180 m to two adjacent 6 m lanes at the base's
12 m entrance. End the road at the edge of the apron. Use a spatial index for plant clearance.

Results and replay never reactivate an impact. Render only the completed list once the impact sequence has finished. Show the original course state during playback.

## Play and rewards

Show the active objective, its range and reward. Show a projected marker, an arrow for
off-screen locations and a live distance in the selected units. Use game hitboxes swept over each step so fast motion cannot skip
small props. Leave the hangar bays open and give each parked jet its own box.
End the run on the first contact. At baseline a direct contact clears the prop.
On ground contact, the Radius track also accepts the closest active target whose
current centre is within the unlocked game radius, measured in three dimensions.
Impact upgrades are specified in [Career](career.md). Play the existing impact sequence before showing
the item name, distance pay, target pay, daily rewards, total and plain-text flight peaks.
Limit the target bonus to one per completed flight. Misses and interrupted flights
still earn the normal distance pay. They earn no target bonus.

On contact play the rocket burst and a separate prop burst. Break the main building
into scattering rubble at the barracks, hangar and Headquarters. Leave neighbouring props playable.
Keep the completed name in results. Remove its ID from the list, marker, visible
intact props and future collisions. Select the first remaining entry in order. After all 40, show “All targets cleared” and keep flying available.
Save cleared IDs with the wallet. Confirming a garage reset reopens every target,
selects the advance scout and makes each first-clear bonus available once again. Undo
restores the prior clears and selects the first remaining target. Clear stale
markers and contact effects after either action. Practice starts
with an independent full list and forgets its clears on leaving practice.
Old non-sequential clears remain credited. Always return to the
first uncleared site after practice without replaying an award.

## Checks

The simulation includes [the five commander sites](ground-campaign.md). A human playthrough of all 40 remains open.

- [x] Place all 40 sites on dry land and leave the source terrain unchanged.
- [x] Verify live contact and near misses at baseline and with Radius.
- [x] Preserve the original roads, first prop, runway and hangar bay checks.
- [x] Check the 60 Hz island simulation without a paid reward. The five vehicle caps
  should each support range for at least the 350 m, 1.06 km, 4.54 km, 15.5 km and
  60 km milestones respectively. This checks the game distance scale only.
- [x] Fly the opening sequence at 60 Hz with a test-only virtual stick and finite fuel. Check every marker’s moving or static contact volume separately. Keep obstructed approaches playable by clearing buildings over multiple launches. Verify that a collapsed lot leaves rubble and that a later flight can pass above it.
- [x] Check the [campaign clock](campaign-pacing.md) with four vehicle purchases and both reward paths.

## Changelog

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

Start new careers with an armed runner (ID 41) at 120 m, worth $90. He runs toward the pad during flight. His marker, replay and hit position use the same clock. Give him a forgiving starter contact area. Show the tank next. Preserve existing clear IDs and rewards. Skip the introduction without pay on saves that already cleared the tank. Reset restores the runner and undo restores the prior course. The four trucks move along the existing pavement. Replace the repeated radar and barracks with two village command posts. Westburn and Northgate each get an office objective. Use existing destructible buildings without duplicates. Show the village exterior for Rusk and the command room for the other three missions. Track the live marker and persist collapsed lots. See [campaign pacing](campaign-pacing.md) for the revised economy. Keep the original flight limits.

Keep the HUD marker clear of the small on-screen scout. Use a chevron just above his head within view and keep the existing edge arrow outside the frame.

## Compact campaign — implemented

Owner files include `src/config/{city-sites,target-course}.ts`, `src/sim/world/{target-course,building-damage}.ts`, `src/game/{campaign-pacing.test,intro}.ts`, `src/render/environment/city-view.ts` and their tests. Halve the two horizontal island dimensions, preserve local footprints, 11 cities, 2,222 urban buildings, 336 village structures and the original numbering for the 40 active slots. Reach Voss at 30 km. Keep scout and tank before the first lieutenant in the nearby village to the left. Use four later city commanders. Convert repeated guards, checkpoints and radars to three HQs, two research facilities and city infrastructure on existing lots. Alternate the two fighter missions with another objective. Give built-in sites briefings and persistent destruction using the actual lot. Verify that the new course reaches the end in the simulation. Target 40 minutes without ads or 30 including reward videos.


The 41-stop simulation exceeded 40 minutes. Retire the duplicate Citadel relay (29), without renumbering saves or changing remaining awards. Keep four standalone barracks including Hilltop and Lake, and retain the city and village inventories. A path can be obstructed by destructible buildings. Players may clear them on earlier attempts. Test for valid objective state, contacts and persistence rather than requiring an unobstructed approach.
