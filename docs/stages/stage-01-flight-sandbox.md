# Stage 1 — Flight Sandbox

| Field | Value |
|---|---|
| Status | in progress — playable sandbox with Blender models; waiting on phone test |

## Goal
Prove the core feel: **one missile** launched from a launcher, piloted by the player over **one environment**,
on desktop and mobile. Play remains a free sandbox. Distance Run adds an optional local career
on the same pad and island, using the same vehicle. Distance Run adds a marked course with inert scenery.

## Scope
- 1 baseline missile, designed in Blender (see `asset-pipeline.md`), with thrust, fuel, steering.
- 1 launcher (static), designed in Blender.
- One Island 01 height map spans 10 km per side in Play and 200 km per side in Distance Run. Both use the same sky, lighting and water.
- Chase camera.
- Controls: keyboard/mouse (desktop) + touch (mobile).
- Minimal HUD: speed, altitude, fuel, throttle.
- Keep motion after fuel depletion. A completed run waits for an explicit retry.
- Debug panel to tweak flight parameters live.
- Settings: graphics presets (low/medium/high/ultra) with per-option overrides incl. clouds/fog toggles, v3 device bindings, mouse and gyro, invert Y, per-axis sensitivity and throttle modes.

## Specs to write (before code)
| Spec | File |
|---|---|
| Tech stack | `specs/tech-stack.md` |
| Missile (baseline) | `specs/missile-baseline.md` |
| Flight model | `specs/flight-model.md` |
| Environment | `specs/environment-sandbox.md` |
| Camera | `specs/camera.md` |
| Optional Distance Run | [arc-run.md](../specs/arc-run.md) |
| Course and Blender scenery | [target-course.md](../specs/target-course.md), [course-art.md](../specs/course-art.md) |
| Daily objectives and bonuses | [daily-challenges.md](../specs/daily-challenges.md) |
| Post-flight peaks and personal-best ghost | [flight-history.md](../specs/flight-history.md) |
| Local earnings, Structure limits and upgrades | [career.md](../specs/career.md) |
| Speed effects and camera shake | [speed-effects.md](../specs/speed-effects.md) |
| Engine, crossing and impact sound | [run-audio.md](../specs/run-audio.md) |
| Controls | `specs/controls.md` |
| HUD | `specs/hud.md` |
| Settings | `specs/settings.md` |
| Asset pipeline | `specs/asset-pipeline.md` |

## Out of scope
Active opponents, cloud saves, extra playable vehicles and music.

## Acceptance criteria (draft)
- [ ] Runs at ≥ 60 fps desktop, ≥ 30 fps on a mid-range phone at "low".
- [x] Missile can be launched, steered, throttled; fuel depletes; behaviour matches `flight-model.md` parameters.
- [ ] Playable with keyboard/mouse and with touch only.
- [x] In Play, restart in < 2 s after a crash without page reload.
- [x] All tunable values come from config mirroring the specs.

## Optional Distance Run
- [x] Distribute ten marked props across the island out to 60 km. Grade roads, base and airfield sites.
- [x] Place the first site at 350 m, triple every target bonus and drive both trucks to the original barracks gate.
- [x] Rebuild scenery in Blender with subdued colours, panel detail and two open hangar bays.
- [x] Pay one bonus per hit and one per completed daily goal. Keep all shop prices unchanged.
- [x] Show the furthest distance, top speed and peak altitude as text after impact. Replay a saved best and keep practice separate.
- [x] Restore the original launch valley and ridge profile on the 200 km course. Match visible
      slopes to ground contact, stream terrain and compare fixed and moving performance.
- [x] Follow the changing path on idle and empty descents, with quicker visual alignment after control upgrades.
- [x] Rotate pitch and yaw with the player’s roll in Distance Run. Compare both banks and inverted flight against Play.
- [x] Offer Test upgrades and Unlimited fuel independently in the garage and results. Start from owned levels and let players adjust all five tracks in either direction without changing the saved career.
- [x] Original Play route, models, pad, island and sandbox simulation preserved.
- [x] Garage, launch angle, short arcade flights, throttle, fuel, pause, retry and local saves.
- [x] Award $0.10–$0.50 per new whole metre, round down to dollars per attempt and keep cash between runs.
- [x] Migrate old progress into four 40-level tracks and two Structure purchases. Keep the previous best and reset backup.
- [x] Offer Fuel, Propulsion, Controls, Structure and Income. Control levels grant pitch stability,
      yaw stability and level glide. Reveal the existing artwork in three steps without editing source models.
- [x] Live pad angle preview and a dedicated follow camera, tested on portrait and landscape viewports.
- [x] Replace scripted flight timing with continuous arcade movement, coast and terrain contact.
- [x] Validate visible upgrades, the uphill glide case and return to the original sandbox.
- [x] Keep the 7 G limit with the $600 Mach 1 shield. Raise it to 9 G with the second $25,000 purchase.
      Only sustained turns above the displayed limit cause part loss. Keep the throttle usable.
- [x] Ramp up to 1,020 m/s at maximum Propulsion. Show m/s and Mach and hold speed at half throttle.
- [x] Pull the camera back subtly with speed. Play a short shake and a double boom at the first crossing.
- [x] Fade out the veil and wake. Keep light vibration above Mach 1 and honor reduced motion.
- [x] Show one ground fireball with dust and lingering smoke. Keep the splash and midair burst separate.
- [x] Keep horizontal carry and speed-based steering during coasting. Settle the downward pace independently.
- [x] End an unprotected crossing in the air, show the cause and settle once. Allow protected runs to continue.
- [x] Measure both island scales with stationary and moving views. Bound the cost of new grass cells on descent.
- [x] Retain momentum on empty, slow the winged descent and return to the original chase view.
- [x] Keep the impact visible before showing distance in m or ft and USD earned. Wait for explicit retry.
- [x] Start without fins. Increase pitch response with the first pair and match Play's pitch command at Controls 40.
- [x] Frame the pad from behind at a slight angle. Blend into the original chase and avoid vertical roll flips.
- [x] Verify F/R with A held after damage, part loss in results and intact artwork on retry.
- [x] Keep the new heading after steering and match all three Play input responses at Controls 40.
- [x] Verify the two fin animations from the right and above. Match chase framing under A/D reversal.
- [x] Slow late purchases, show the next goal and offer a reversible reset of cash, upgrades and targets.

## Progress log
- 2026-12-13 — Added 24 [civilian districts](../specs/civilian-scenery.md) with winding roads and
  Blender landmarks. Both modes offer [daylight and weather](../specs/sky-weather.md), four camera
  angles, optional cockpit instruments, wind and rain, and [flight replay](../specs/flight-presentation.md).
  Updated the [workshop](../specs/screens.md) with animated previews and centered results with Retry.
  Improved loading, screen transitions and [touch controls](../specs/controls.md). Halved
  [first-clear rewards 5–10](../specs/target-course.md) to a new course total of $298,380.
  Left prices, other income and progression milestones unchanged. All 917 tests, TypeScript,
  ESLint and the production build passed. Browser checks covered the workshop, both modes,
  rain at sunset, a clear morning, portrait and landscape layouts, impact, replay and Retry.
  The 73 m test flight still showed $7 after replay. Touch input was tested with synthetic events.
- 2026-12-13 — Verified [coasting in Distance Run](../specs/arc-run.md#coasting-checks-on-2026-12-13).
  The empty and idle runs retained horizontal movement, roll-relative input and a changing
  visual pose. Compared delayed and ongoing input on the island. All 891 tests, TypeScript,
  lint and production build passed. Checked the model and a complete browser practice run.
- 2026-12-13 — [Garage reset](../specs/screens.md) now reopens all ten targets at the tank.
  [Undo](../specs/career.md) restores previous clears, cash and upgrades even after reload.
  Kept best distance and [daily awards](../specs/daily-challenges.md). Halved only
  [target bonuses 6–10](../specs/target-course.md), bringing the full course to $578,130.
  Checked reset, the selected tank, all payouts and undo after reload in the browser.
  All 876 tests, TypeScript, ESLint and the production build passed.
- 2026-12-13 — Moved the [tank](../specs/target-course.md) 100 m closer. Tripled the ten
  [first-clear rewards](../specs/career.md) to $180–$360,000. Checked that existing saves retain clears.
  Replaced both loops with [marked roads](../specs/course-art.md) that join at the barracks driveway.
  Verified the trucks on the slopes and parked outside the gate in WebGPU. Verified the picker with
  fresh and existing saves. All 871 tests, TypeScript, ESLint and the production build passed.
- 2026-12-13 — Moved [all ten sites](../specs/target-course.md) outwards and
  increased each target award tenfold. Saved career clears separately from practice.
  The distance-only reference career first cleared the 450 m site on attempt four.
  Added a small [starter response increase](../specs/arc-run.md), a stronger
  [upper-throttle sound](../specs/run-audio.md), two timed [bursts](../specs/rocket-effects.md)
  and [building breakup](../specs/course-art.md) using the existing Blender meshes.
  A portrait practice run showed the two impacts, 451 m, no payout and Radar selected
  with nine left. Restart showed Ready and 0 m/s with the selected marker. Reviewed
  both buildings in WebGPU and dust edges in High WebGPU and Low WebGL2. All 864
  tests in 106 files passed along with TypeScript, ESLint and the production build.
  Physical phone testing and manual runs to every site remain open.

- 2026-12-13 — Replaced the results graphs with [text peaks](../specs/flight-history.md).
  Added [individual test levels](../specs/career.md) in the garage and results. A portrait
  preview showed 80 m, 39 m/s and 7 m in practice with no payout. Disabling both options
  restored the regular shop and a 73 m career flight earned $7. A later 80 m practice run
  preserved both values. Verified the pinned summary in landscape and on desktop after
  resizing with the Income button focused. All 836 tests in 105 files
  passed, along with TypeScript, ESLint and the production build.

- 2026-12-13 — Added [ten course targets](../specs/target-course.md), [Blender scenery](../specs/course-art.md),
  [daily rewards](../specs/daily-challenges.md) and [flight history](../specs/flight-history.md).
  Verified the exported models in Blender. A portrait browser run returned 73 m and $7,
  updated the daily counters and showed four synchronized charts. Retry showed the cyan
  ghost. The desktop preview retained the record and displayed the 60 km selection.
  All 832 tests in 106 files passed along with TypeScript, ESLint and the Vite build.
  Physical phone testing and manual completion of every site remain open.

- 2026-12-13 — Verified [adaptive resolution](../specs/graphics-settings.md#9-adaptive-resolution),
  [renderer sizing](../specs/renderer.md), [parallel startup](../specs/game-composition.md),
  the [course worker](../specs/terrain-authoring.md) and [deferred maps](../specs/terrain-material.md).
  Tested Low → Ultra live, practice flight and WebGL2 in production previews.
  [Vegetation](../specs/vegetation.md) and [scatter](../specs/scatter.md) go idle at altitude.
  [Terrain bounds](../specs/terrain-lod.md) gate [shadow updates](../specs/environment-sandbox.md).
  In the [paired 5 km comparison](../specs/graphics-settings.md#controlled-comparison-at-5-km),
  Ultra median queue time fell from 5.60–5.70 to 2.80 ms. The 773 tests, TypeScript, ESLint
  and Vite build passed. All JavaScript chunks were below 500 kB. Phone testing remains open.
- 2026-12-13 — Verified [terrain relief](../specs/environment-sandbox.md), [streaming](../specs/terrain-lod.md)
  and [empty-tank poses](../specs/arc-run.md). Two final [WebGPU measurements](../specs/graphics-settings.md#84-distance-run-relief-comparison)
  gave moving medians of 5.70 ms on High and 6.70–7.15 ms on Ultra. The production browser preview
  reached about 9 km above the terrain, coasted with an empty tank and showed a 39,436 m practice
  result. Switched to Play and back with the same career. All 746 tests, TypeScript, ESLint and Vite
  passed. Vite reported the existing large-chunk warning.
- 2026-12-13 — Verified [roll-relative steering](../specs/arc-run.md) and [reversible practice](../specs/career.md).
  Checked the garage in portrait and landscape, then flew past 121 km with both options enabled.
  Returning from the menu restored the same cash, best distance and five upgrade levels with both
  switches off. All 720 tests, TypeScript, ESLint and the Vite build passed. Vite flagged the large bundle.
- 2026-12-12 — Checked the [chase pullback](../specs/camera.md), [timed Mach effects](../specs/speed-effects.md),
  [sound mix](../specs/run-audio.md), [ground impact](../specs/rocket-effects.md) and [long descents](../specs/arc-run.md).
  The starter paid $7 for 73 m, the short-fuel trial paid $733 for 7,339 m and the protected
  maximum flight upgrades reached 40,991 m. Reviewed the ground edge in the browser and corrected
  visible cuts in the dust. The embedded preview still slowed intermittently. All 697 tests,
  TypeScript, ESLint and the production build passed.
- 2026-12-12 — Verified the [40-level career](../specs/career.md), [speed and coasting](../specs/arc-run.md),
  both Structure purchases, high-speed camera, HUD, sound and crossing effects. The protected browser run
  reached 1,020 m/s and finished at 41,099 m. Measured [both island scales](../specs/graphics-settings.md)
  and checked the return to Play. All 674 tests, TypeScript, ESLint and the production build passed.
  A phone-sized preview was checked. Physical phone testing remains open.
- 2026-12-12 — Replaced the input-based [meter](../specs/arc-run.md) and consolidated
  [Structure](../specs/career.md) into one purchase. Earlier purchases count as owned.
  In the browser a slow run with A held showed 1.0 / 7 G and paid $71 normally. Checked
  both shops at 319 px. All 636 tests, TypeScript, ESLint and the Vite build passed.
- 2026-12-12 — Fixed the [yaw and chase issue](../specs/camera.md) and verified 1,152 camera
  scenarios. Checked the [steering artwork](../specs/career-cosmetics.md) on the original model.
  Tested the [new pricing](../specs/career.md) with two spending strategies, verified garage
  reset after reload and played a separate run through impact and results. All 628 tests,
  TypeScript, ESLint and production build passed. The embedded preview still slowed intermittently.
- 2026-12-12 — Verified the [steering and damage revision](../specs/arc-run.md) across 2,112 simulated
  runs and in the browser. Fin loss left throttle adjustable and a 135 m run paid $135.
  [Moving scatter and ground cover](../specs/scatter.md) took 32% less CPU time on High and
  39% less on Ultra in the local benchmark. The live preview still dropped to 1 FPS intermittently.
  See [graphics measurements](../specs/graphics-settings.md) for both fixed-camera passes.
  Corrected the FPS readout to track actual time. All 611 tests, tsc, ESLint and Vite build passed.
- 2026-12-12 — Reproduced the early ending with Controls 1 and S. Verified a 34 m ground
  impact, explosion and $34 summary after the fix. Also checked a winged forest run, collision
  visibility, the original chase view and a 233 ft imperial result on a narrow browser viewport.
  All 579 tests, TypeScript, ESLint and Vite build passed. Physical phone verification remains open.
- 2026-12-12 — Revised [Distance Run](../specs/arc-run.md) motion, [camera](../specs/camera.md)
  and [control visuals](../specs/career-cosmetics.md). Tested angle changes, all three purchases,
  launch, glide and returning to Play in the local browser. The production preview paid $100
  for a 100 m starter run. All 557 tests, TypeScript, lint and the production build passed.
- 2026-12-12 — Added Main menu to both pads and a direct mode switch below Resume in Pause.
  Browser preview confirmed both routes and a switch from a partial run that took cash from $32 to $38.
  All 538 tests, TypeScript, lint and the production build passed.
- 2026-12-12 — Set the main menu and browser title to **Tactical Missile Launcher**.
- 2026-12-12 — Added the optional Distance Run career and checked both paths in the browser.
  Verified a $175 Structure purchase, retry, reload, warning recovery and a 32 m overload payout.
  Desktop and portrait previews used browser viewports. Physical phone checks remain open.
- 2026-12-09 — built in parallel by 4 agents (flight, environment, input+camera, UI kit) + integration. 250 tests, typecheck, lint, build passing. Verified in browser on WebGPU and `?webgl=1`: menu → launch → fly → crash → restart.
- 2026-12-09 — Mk1 Dart + Launcher 01 designed in Blender (approved by user), exported to GLB, loaded before the menu with placeholder fallback; 267 tests passing.

## Remaining for Stage 1
- [x] Blender missile + launcher models replace placeholders (Mk1 Dart 1 372 tris, Launcher 01 2 230 tris; placeholders kept as load-failure fallback)
- [ ] Touch controls verified on a real phone; FPS measured on mid-range phone
- [ ] Debug panel for live flight tuning
- [x] Island terrain authored in Blender and loaded from a height map ([terrain-authoring](../specs/terrain-authoring.md)) — Island 01: northern ridge, gorge, west bay, hills, beaches
- [x] Rocket effects: HDR flame + bloom, smoke trail, launch blast, crash explosion/splash ([rocket-effects](../specs/rocket-effects.md))
- [x] First real missile at true scale: Tomahawk with booster separation ([missile-tomahawk](../specs/missile-tomahawk.md))
- [x] 10 km map for real-scale missiles: v2 island, chunked terrain LOD, camera-centred scatter ([terrain-authoring](../specs/terrain-authoring.md), [terrain-lod](../specs/terrain-lod.md))
- [x] Realistic terrain: erosion simulation (gullies, ridges, riverbeds) + flow/deposit masks driving rock/gravel placement ([terrain-erosion](../specs/terrain-erosion.md))
- [x] Realistic vegetation: Blender trees with painted needle/leaf/bark textures, distance stand-ins, wind sway, leaf translucency, grass + bush ground cover ([vegetation](../specs/vegetation.md)); terrain anti-tiling ([terrain-material](../specs/terrain-material.md) rule 11); GTAO ambient occlusion and desktop default High ([graphics-settings](../specs/graphics-settings.md))
- [x] Measured all 12 vegetation/AO views in browser via WebGPU queue (`?perf=1`, graphics-settings §8).
- [x] Graphics presets Low/Medium/High/Ultra + overrides (clouds, fog, bloom, …) ([graphics-settings](../specs/graphics-settings.md))
- [x] Terrain textures: CC0 sand/grass/rock/snow blended by height and slope ([terrain-material](../specs/terrain-material.md))
- [x] Terrain look refinement: detail normals ([terrain-material](../specs/terrain-material.md)), [ocean](../specs/ocean.md), [atmosphere](../specs/atmosphere.md), [scatter](../specs/scatter.md) — terrain-authoring §9
- [x] Bounded tree batches, altitude LOD, half-resolution High AO at 9 samples and fixed-view recheck (graphics-settings §8).
- [x] Longer sun shadow range, sky fill, valley fog, glare, depth shelf and secondary foam line (environment-sandbox, atmosphere, ocean).
- [x] Custom keyboard and controller maps, live pause hints, v3 migration, axes, hold/step throttle, mouse and tilt settings (controls §9). Browser verified swap, reload, pause, cancel and reset.
- [ ] Measure Medium on an actual iGPU (low-power request still selected NVIDIA Blackwell).
- [ ] Physical gamepad and phone tilt checks.
- [x] Headless Blender tree variants, dry grass and tints, wet beach, cliff strata, flow stones, launch dust and heat shimmer. Re-measured after visuals (graphics-settings §8).
- [x] 2026-12-12 verification: 504 Vitest tests, tsc, ESLint and Vite production build passed. Previewed WebGPU and forced WebGL2. Production ignores the perf query. Vite flagged a 1.08 MB minified bundle.
