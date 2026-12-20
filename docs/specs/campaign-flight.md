# Highlands campaign flight and presentation
Stage 1 · Implemented locally • 2026-12-19

Owner files include src/game/{arc-session,app,player-input}.ts, src/sim/arc-run.ts, src/config/{arc-run,campaign-regions}.ts, src/render/missile/{fleet,vehicle-models}.ts, assets-src/blender/build_campaign.py, src/game/intro.ts, scripts/intro.py and src/ui/hud/target-marker{.tsx,.css,.test.tsx}.

## Acceptance
- Lead to the selected target with optional [route rings](sky-rings.md) worth $10 per crossing. Keep the five campaign vehicles. A new player sees Play and a locked Sandbox. Play starts the narrated broadcast and camera move, then shows the launch pad with the first ground objective. A returning player can resume from the workshop. Show a readable control hint. Keep the entire impact interval before opening the results workshop. Selecting or buying a track animates the current vehicle, respecting reduced motion.
- Grade steering on speed, control upgrades and an arcade feel per hull, independently of remaining fuel. Permit free roll-relative yaw and pitch while coasting. Preserve horizontal travel in long descents, with gravitational sag, wing glide, gradual settling and damped input. Apply automatic full power in campaign and practice. Coast after fuel exhaustion. Use Mouse or WASD steering on desktop. Drag on open canvas on mobile and release to stop steering. Separate body animation from gameplay.
- Track one of 23 objectives. Use the [endgame sequence](endgame.md) with Sarmat for missions 21–23. The column is a road objective. Remove all incoming waves and launch site damage.
- Original Blender meshes in one metric GLB, +Z nose, +Y up. Grad 2.73×.122 intact. Tomahawk 6.2×.53 with folding 2.6 span and detachable booster. Khorramshahr 13.3×1.7 intact. Sejjil 18×1.25 one split. Sarmat 35.3×3 two splits. Scale camera with vehicle size. Use the fictional acceleration stages from [Distance Run](arc-run.md) and shared release times for the visual components. Distinct trails, cosmetic timings and silhouettes, replay resets. Keep the existing rocket impact at level zero. Stronger and wider effects respond to distinct upgrade tracks. Keep the latest 64 qualifying [impact craters](impact-craters.md) for terrain rendering and contact. See [campaign playability](campaign-playability.md) for regional rules, workshop guidance and results.
- Validate stock, coasting, input, model structure, reward isolation, retry, first launch, final site and portable build. All asset builds use local tools. Portal integrations stay optional in the standalone build.


## Integration checks
- Check all five vehicles for level lateral axes, zero commanded roll and centred fins during a neutral launch. Preserve gravitational sag and the [camera](camera.md) transition from an offset pad view to centred chase.
- Keep the career best and explicit replay. Use only the active vehicle during play.
- Test compound damage, single payout and next-sortie recovery. Inspect the exported geometry and stage visibility at playback and rewind. Keep the menu inert behind the intro.

## Presentation and sources

- See the [research register](../research/campaign-exteriors.md) for dimensions, exhibit attribution and uncertainties. The scene and export are assets-src/campaign-fleet.blend and public/assets/models/campaign-fleet.glb. Runtime art uses named nodes and vertex colours. The original scene remains available for archival tests.
- Fictional animation cues in seconds are 0.85 for booster release, 0.85–1.6 for wing extension, 4.5 for Sejjil and 3.8 and 9.2 for Sarmat. Exhaust scale by vehicle is 0.29, 1, 1.5, 1.65 and 2.6. Multiply exhaust length by the current acceleration factor in flight and replay. Replay changes visibility without spawning physics objects. Steering animates only existing panels.
- The [14-second film](opening-film.md) starts with narration on first Play. Respect platform mute and allow Skip, Escape and Space. Follow the film with a view that travels from the command center to the pad with a distance readout. Subsequent launches and retries go straight to the pad.
- Early tests cover exported scale, stage rewind, paid and practice paths, input, vehicle handoffs, progress after reload and peak statistics in src/game/{campaign-flight,flight-history,player-input}.test.ts and the camera unit tests. Other owner files include src/render/environment/course-view.ts, src/render/camera/{distance-camera,flight-views}.ts and src/config/settings-defaults.ts.

## Changelog

- 2026-12-20 — Implemented a neutral launch check in `src/game/campaign-flight.test.ts`. All five hulls remain level laterally as the viewing angle changes. The exported fin pivots return to level on screen in centred chase.

- Renumbered the final three Sarmat missions for the second airfield objective.

- 2026-12-19 — Added optional [hoops](sky-rings.md), two [base encounters](base-defence.md) and the [approach whistle](approach-sound.md).

- 2026-12-19 — Removed site captures from the flight loop while retaining launch scenery for replay.
- Removed the attacking wave clock, visitor rendering, platform camera cut and payout machinery.

- 2026-12-19 — Documented automatic power, touch steering, regional rules and terrain contact.

- Added an independent attacker pin and three volleys. Checked interception between shots, hull deductions, the final approach and harmless workshop arrivals.

- Verified exhaust length and stage separation together during replay.

- 2026-12-18 — Specified the automatic transition from broadcast to launch pad on first Play.

- 2026-12-18 — Moved the voiced broadcast to Play and verified the ending and retry paths.

- 2026-12-18 — Verified the complete fixed course by virtual gamepad, rotating visitors in the workshop, harmless workshop arrivals and delayed repairs at the next launch.

- 2026-12-18 — Specified stationary campaign objectives, occasional approaches and safe workshop movement after the first launch.

- 2026-12-18 — Replaced the single vehicle and rings with five campaign tiers, a broadcast, a sequential objective and defence pressure. Added flight and replay checks and separate platform-loss framing.
