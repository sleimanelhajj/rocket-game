# Distance Run target course

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Course art](course-art.md), [Career](career.md), [Distance Run](arc-run.md), [HUD](hud.md) |
| Owner files | `src/config/target-course.ts`, `src/sim/world/{course-roads,target-course,target-course.test,distance-world,sandbox-world}.ts`, `src/sim/arc-run.ts`, `src/render/environment/{course-view,road-surface,course-view.test}.ts`, `src/render/camera/{course-marker,course-marker.test}.ts`, `src/game/{arc-session,app,career,career.test,island-01.asset.test}.ts`, `src/render/environment/building-breakup.ts`, `src/render/effects/course-impact.test.ts`, `src/game/distance-goals.test.tsx`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.tsx`, `src/ui/course-view.fixture.ts`, `src/ui/screens/target-list.{tsx,css}`, `src/ui/hud/target-marker.{tsx,css,test.tsx}` |

## Course

Only Distance Run adds fictional arcade scenery. Use ten independently scored props
on both sides of the island. The display order runs from the start to 60 km.
Prices and per-metre earnings stay unchanged. Longer trips and smaller or moving props
pay larger one-time bonuses per career. Practice shows the result with no payout.

| # | Scene | Approximate distance | USD |
|---|---|---|---|
| 01 | Tank | 350 m | 180 |
| 02 | Radar | 1.06 km | 1,350 |
| 03 | Army truck on the valley road | 2.1 km | 6,600 |
| 04 | Barracks in a fenced base | 4.5 km | 10,500 |
| 05 | Missile defence system | 11.3 km | 18,000 |
| 06 | Army truck on the ridge road | 19.9 km | 25,500 |
| 07 | Airfield hangar | 36.4 km | 33,750 |
| 08–09 | Two independently parked fighter jets in the same hangar | 36.4 km | 56,250 each |
| 10 | Missile defence battery | 60.4 km | 90,000 |

Move only the tank start 100 m closer. This supersedes the previous four-attempt
benchmark. Keep awards 1–4 and halve the current awards for 5–10. The total is $298,380. Retain daily rewards, upgrade
prices, income, the island scale and the relative layout of the airfield.

Use a shared layout for the rendered scenery, indicators and game collisions. Locally
level the Distance Run grid at the sites, including under the whole first prop.
Keep the second site's slope transition clear of the first. Keep Play, the pad,
sea and shore intact.
Keep plant and stone placement clear of buildings, runway and the marked road.
Both trucks start at their prior site coordinates. Two open approaches link the
valley and ridge to the entrance of the unchanged barracks. The trucks follow
the changing ground height, slow to a stop outside the entrance on opposite
sides and remain there until a new run. No loops, wrapping or jumps. Markers,
scenery and contacts use the same poses. Clearing a truck leaves its road in place.
Use elapsed run time for traffic so pause, retries, rendering and scoring agree.
Load one shared Blender asset on demand. Cull distant art, retaining the selected marker.
These are inert props, with no detection, targeting assistance or combat simulation.

Use open [Catmull–Rom curves](https://threejs.org/docs/pages/CatmullRomCurve3.html)
and [distance sampling](https://threejs.org/docs/pages/Curve.html) from the existing
Three.js dependency. Cache rows once per island. Keep an 8 m lead-in under the
rear wheels. Narrow the final 180 m to two adjacent 6 m lanes at the base's
12 m entrance. End the road at the edge of the apron and stop each truck 12 m
short of that edge. Keep live range, location and collision checks in sync even
after a truck moves outside its old loop. Use a spatial index for plant clearance.

Results and replay never reactivate an impact. Render only the completed list once the impact sequence has finished. Show the original course state during playback.

## Play and rewards

The garage lists uncleared choices with range and reward. The player can change the
highlighted item before and during a run. Show a projected marker, an arrow for
off-screen locations and a live distance in the selected units. Selection affects
display only. Use game hitboxes swept over each step so fast motion cannot skip
small props. Leave the hangar bays open and give each parked jet its own box.
End the run on the first contact. Play the existing impact sequence before showing
the item name, distance pay, target pay, daily rewards, total and plain-text flight peaks.
Limit the target bonus to one per completed flight. Misses and interrupted flights
still earn the normal distance pay. They earn no target bonus.

On contact play the rocket burst and a separate prop burst. Break the main building
into scattering rubble at the barracks and hangar. Leave neighbouring props playable.
Keep the completed name in results. Remove its ID from the list, marker, visible
intact props and future collisions. Select the next remaining ID in order, wrapping
at the end. After all ten, show “All targets cleared” and keep flying available.
Save cleared IDs with the wallet. Confirming a garage reset reopens every target,
selects the tank and makes each first-clear bonus available once again. Undo
restores the prior clears and selects the first remaining target. Clear stale
markers and contact effects after either action. Practice starts
with an independent full list and forgets its clears on leaving practice.
Verify advancing after an out-of-order clear, wrapping after the final ID, and
returning to the career list after a practice session without replaying an award.

## Checks

Verified both roads in a WebGPU preview using the island grid and course models.
Each truck stayed on the pavement mid-route and parked facing the gate.
The game showed all ten payouts on a fresh profile, including $180 at 350 m.
A profile with two completed goals still offered exactly eight choices.

In the previous 450 m layout the phone-sized production preview completed a 451 m
practice run. The tank was visible at the first flash and disappeared during
the second. The results showed no payout, nine remaining choices and Radar
selected. Regression tests cover out-of-order clears, wraparound, empty state,
same-session retries, saved clears and practice isolation.

Revised scenery uses the [muted Blender finish](course-art.md). Keep marker selection
independent of the launch key, reserve the picker lane for compact-screen arrows and
match collision areas to the revised art, allowing small game tolerances for vehicles.
Always persist career earnings before the optional replay. Keep the daily count current
on every garage tab. Show the furthest distance once using the same whole metres as the wallet.

Checked dry-land placement, unchanged Play terrain, clear footprints, traffic, scoring,
marker bounds, session handling and browser navigation. A sample of 35 simulated runs
with full upgrades and finite fuel reached a maximum distance of 62.3 km. This checks
the distance scale only. Individual results depend on player input.

## Changelog

- 2026-12-14 · See [Highland Drive and sky rings](highland-drive.md) for the driving mode, optional arcade objectives and graphics updates.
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
