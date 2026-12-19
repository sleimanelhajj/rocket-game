# Highlands campaign flight and presentation
Stage 1 · Implemented locally • 2026-12-19

Owner files include src/game/{arc-session,app,defence,player-input}.ts, src/sim/arc-run.ts, src/config/{arc-run,campaign-regions}.ts, src/render/missile/{fleet,vehicle-models}.ts, assets-src/blender/build_campaign.py, src/render/environment/raid-view.ts, src/game/intro.ts, scripts/intro.py and src/ui/hud/target-marker{.tsx,.css,.test.tsx}.

## Acceptance
- Replace sky rings, ring payouts and the WX-17 in the playable build. A new player sees a single Play button. Play starts the narrated broadcast and camera move, then shows the launch pad with the first ground objective. A returning player can resume from the workshop. Show a readable control hint. Keep the entire impact interval before opening the results workshop. Selecting or buying a track animates the current vehicle, respecting reduced motion.
- Grade steering on speed, control upgrades and an arcade feel per hull, independently of remaining fuel. Permit free roll-relative yaw and pitch while coasting. Preserve horizontal travel in long descents, with gravitational sag, wing glide, gradual settling and damped input. Apply automatic full power in campaign and practice. Coast after fuel exhaustion. Use Mouse or WASD steering on desktop. Drag on open canvas on mobile and release to stop steering. Separate body animation from gameplay.
- Track the 20 campaign objectives independently from approaching attackers. The final vehicle unlocks headquarters. A separate tank, helicopter or jet occasionally approaches during career play. Keep the campaign objective selected unless the player explicitly switches. Show a separate red pin with live distance and off-screen direction immediately. Give each approaching unit three visible shots in the last 7.5 seconds, each with a muzzle flash and travelling tracer. Remove 10, 11 and 13 hull points on arrival in flight. Allow an interception between shots. Keep shopping harmless. At zero integrity end the sortie and repair the platform on the next launch without deleting progress. No attacks on a cleared campaign. Wave state lasts only for the current session.
- Original Blender meshes in one metric GLB, +Z nose, +Y up. Grad 2.73×.122 intact. Tomahawk 6.2×.53 with folding 2.6 span and detachable booster. Khorramshahr 13.3×1.7 intact. Sejjil 18×1.25 one split. Sarmat 35.3×3 two splits. Scale camera with vehicle size. Use the fictional acceleration stages from [Distance Run](arc-run.md) and shared release times for the visual components. Distinct trails, cosmetic timings and silhouettes, replay resets. Keep the existing rocket impact at level zero. Stronger and wider effects respond to distinct upgrade tracks. Keep the latest 64 qualifying [impact craters](impact-craters.md) for terrain rendering and contact. See [campaign playability](campaign-playability.md) for regional rules, workshop guidance and impact comparison.
- Validate stock, coasting, input, waves, model structure, reward isolation, retry, first launch, final site and portable build. All asset builds use local tools. Portal integrations stay optional in the standalone build.


## Integration checks
- Keep the career best and explicit replay. Use only the active vehicle during play. The raid reuses the course tank template without a second model fetch.
- On platform loss, frame the launch point from 22 m behind and 8 m above, hide the destroyed launcher and centre the blast there. Keep the actual flight position for the report. Retire expired contacts before hit testing the next step.
- Test cumulative pad damage (34 points per arrival), interception repair (15 points), single payout and next-sortie recovery. Inspect the exported geometry and stage visibility at playback and rewind. Keep the menu inert behind the intro.

## Presentation and sources

- See the [research register](../research/campaign-exteriors.md) for dimensions, exhibit attribution and uncertainties. The scene and export are assets-src/campaign-fleet.blend and public/assets/models/campaign-fleet.glb. Runtime art uses named nodes and vertex colours. The original scene remains available for archival tests.
- Fictional animation cues in seconds are 0.85 for booster release, 0.85–1.6 for wing extension, 4.5 for Sejjil and 3.8 and 9.2 for Sarmat. Exhaust scale by vehicle is 0.29, 1, 1.5, 1.65 and 2.6. Multiply exhaust length by the current acceleration factor in flight and replay. Replay changes visibility without spawning physics objects. Steering animates only existing panels.
- The [18-second film](opening-film.md) starts with narration on first Play. Respect platform mute and allow Skip, Escape and Space. Follow the film with a view that travels from the command center to the pad with a distance readout. Subsequent launches and retries go straight to the pad.
- Start a single session clock at the first actual career launch. Count active flight and visible workshop or results time across retries. Freeze for menus, prelaunch, pauses, replays, pending ads, hidden tabs and practice. Allow 180 s before the first approach. Cycle through 240, 300 and 180 s between subsequent appearances. Interceptions and retries never reset the clock. The visible approach lasts 32 s plus 4 s per vehicle tier. Raiders keep moving during shopping and purchases. Retire any arrival in the workshop harmlessly without charging integrity, forcing a launch or interrupting a purchase.
- Bonuses start at $55, $100 and $175, adding another base amount per three waves. No paid progress or defence pressure in practice. See [career](career.md) for reward timing and [course](target-course.md) for objective order.
- Early tests cover exported scale, stage rewind, paid and practice paths, input, breach framing, pad repairs, hull retention and peak statistics in src/game/{campaign-flight,defence,flight-history,player-input}.test.ts and the camera unit tests. Other owner files include src/render/environment/course-view.ts, src/render/camera/{distance-camera,flight-views}.ts and src/config/settings-defaults.ts.

## Changelog

- 2026-12-19 — Documented automatic power, touch steering, regional rules and terrain contact.

- Added an independent attacker pin and three volleys. Checked interception between shots, hull deductions, the final approach and harmless workshop arrivals.

- Verified exhaust length and stage separation together during replay.

- 2026-12-18 — Specified the automatic transition from broadcast to launch pad on first Play.

- 2026-12-18 — Moved the voiced broadcast to Play and verified the ending and retry paths.

- 2026-12-18 — Verified the complete fixed course by virtual gamepad, rotating visitors in the workshop, harmless workshop arrivals and delayed repairs at the next launch.

- 2026-12-18 — Specified stationary campaign objectives, occasional approaches and safe workshop movement after the first launch.

- 2026-12-18 — Replaced the single vehicle and rings with five campaign tiers, a broadcast, a sequential objective and defence pressure. Added flight and replay checks and separate platform-loss framing.
