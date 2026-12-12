# Distance Run · optional arcade mode

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `src/sim/arc-run.ts`, `src/sim/arc-run.test.ts`, `src/config/arc-run.ts`, `src/config/career.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/game/app.ts`, `src/game/mode-navigation.test.tsx`, `src/game/island-01.asset.test.ts` |
| Depends on | [career](career.md), [controls](controls.md), [camera](camera.md), [screens](screens.md) |

## 1. Scope
Select Distance Run from the existing main menu to enter a one-rocket arcade career.
Play still starts the original sandbox. Both modes share the original, unchanged rocket, launcher,
environment and effects. Distance Run adds a dedicated camera and temporary visual layers.
Use game motion in fictional units. No real vehicle parameters.
The existing sandbox continues to run independently.

## 2. Run
Start in the garage. Play or retry resets the gate and throttle. The angle persists between runs in
this session (0–85° relative to the horizon, whole degrees, default 20). Angle editing is locked after
departure. Both the launch button and the mapped launch action start a run. Flight controls affect
the current run only. Record peak horizontal displacement from spawn, never path length. Award on every
whole metre per career.md. Settle at first contact, boundary exit, restart, quit or page exit.
Show the explosion or splash for 2.5 seconds of visible playback before presenting the final
distance and USD earned over the impact scene. Results and purchases preserve the final pose,
run id and totals. Only a deliberate retry returns to the pad. Preserve paid upgrades across reloads.
Freeze simulation and pending results while paused or in settings. Show the original launch view in the garage.
On pagehide, bank a partial run and return via pause to the menu so a cached page cannot resume a closed run.

## 3. Distance Run movement
Use a fixed-step arcade movement controller with velocity, momentum, gravity and damping.
There are no angle-to-range tables, prescribed peak heights or automatic end times. Each active
60 Hz tick advances the game character and queries the heightfield once during normal flight.
Interpolate poses for drawing. The loop follows the fixed-step and interpolation approach in
[Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/).
The values below are fictional game settings. Keep the sandbox controller and all asset files intact.

- Update the on-screen pose immediately when the slider changes, including at 0 and 85 degrees.
  Freeze the selection on departure. Both snapshots agree at rest. No money for moving the slider.
- Ease out of rest over 0.32 game seconds. Base jump speed 31.5 game units/s. Apply the
  1, 1.2, 1.45, 1.75 propulsion bonuses. Use the selected game angle for the initial direction.
- Reserve 4, 8, 12 or 16 seconds at full power. Spend in proportion to applied power.
  Releasing throttle stops expenditure without deleting momentum. The player can resume power with
  remaining charge. Coast at exhaustion. Only surface contact or leaving the course ends motion.
- Preserve both horizontal components at zero power, including the last turn. Carry upward
  momentum through depletion. A neutral coast has a parabolic path with a downward change
  of 10 game units/s each second. Full power reduces that value by the tank multiplier.
  Apply powered pace corrections only while powered. Keep the displayed slope continuous.
- Pitch bonuses apply only with power so they cannot sustain a climb after
  the tank empties. Releasing all power allows a natural coast. Stop on the pad at zero throttle.
  Check that the default run is shorter than the best starter band without forcing the previous
  55 m keyframe limit. A full steering input must not maintain indefinite flight after exhaustion.
  The pace response is 1.6/s. Glide eases at 1.9/s.
  Match the existing sandbox pitch, yaw and roll input limits, easing, reversal and release at equal game speed
  and remaining fuel fraction when Controls reaches level 3. The career course, gravity, fuel,
  scoring and glide rules remain separate. Verify against the free Play controller tick by tick.
  Give the starter 15% pitch, limited yaw (12/65 of full) and 15% roll. Level 1 grants 75% pitch.
  Level 2 keeps that pitch and unlocks full yaw and roll input.
  Test level 1 against the starter's vertical response relative to neutral input at the same
  level. Expect at least four times the steering response. Retire the former forced 5 m
  height bonus test, which exceeded the newly requested free Play input limits.
  Turn the current heading gradually on powered ticks. Keep the new heading when the turn
  eases to a stop. Do not add sideways speed, automatic drift, starter wobble or a pull toward
  the original course. Show the turn on the same tick on the model and in movement. A/D turn
  left/right, including across the heading wrap. Roll accumulates gradually in Play's direction.
  Neutral input stops rotation after release. Preserve the existing unpowered coast.
  Level 3 grants powered level glide
  after the initial climb. Preserve the same upward momentum and forward pace as the previous
  level until the crest. A flat start can glide immediately. A powered glide eases toward level,
  then eases into a slow fall toward 6 game units/s when unpowered. Apply the slow fall only
  after the crest, including if the player ran dry on the way up. After six seconds of unpowered
  descent, ease out of the bonus over two seconds into a half-speed fall. Restore the bonus
  gradually with power. The longest held-input island regression must end within a minute
  without a time-based cut or a forced change of camera.
  Resolve the last fraction of the contact step against the ground or sea, so the final pose,
  burst and paid distance agree. Only a crossing needs extra height samples.
- Restore the original model on exiting Distance Run. Show each control upgrade in the garage,
  during flight and on retry as specified in [career cosmetics](career-cosmetics.md).
- Structure starts at 7 G. The [single purchase](career.md) covers the full 9 G game meter.
  Keep the meter at 1.0 on the pad, at low speed, going straight, rolling without turning,
  coasting, or following a natural arc with no steering. Never score key presses, raw stick
  positions or purchased levels. Use the turn visible between successive movement samples,
  limited to the portion introduced by steering this tick. Apply a speed bonus only in the
  upper part of the game's pace range. Both speed and a sustained, pronounced turn must
  be present for a break. A brief steering tap or a gentle turn must be safe.
  This is a fictional game score. Use a bounded curve, round to the displayed tenth once
  and compare that same value with the limit. The full upgrade always covers the score.
  Clear the timer within budget. After 0.8 s of continuous excess, mark one break for the
  rest of the run. Do not overwrite throttle, cancel input, end the run or freeze the tank.
  Report the age of that break to [the artwork](career-cosmetics.md) from the game clock.
  Keep the HUD and result cause separate from surface effects. Retrying restores purchased
  controls and the intact model. No damage is written into the save.

### Damage penalties
Use fictional game penalties. Tip loss on the bare starter reduces the pace bonus substantially,
adds speed loss over time and retains 80% of the starter's steering. A fin or wing loss retains
20% of that level's steering, including roll. Losing a wing also cancels the level-glide reward.
The player can always adjust throttle with fuel remaining. Empty tanks cannot reignite.
Keep counting distance through contact and show which piece was lost in the summary.
General background for the visual cues and controls comes from NASA's
[aircraft rotations](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/aircraft-rotations/)
and [drag overview](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag/).
These sources do not define the upgrade multipliers or balance of this game.

## 4. Acceptance
- [x] Verify steady and slow runs, gentle turns, roll alone, capped high-speed turns,
      interrupted warnings, a sustained overload and complete protection after purchase.
- [x] Compare all three commands against Play, including reversals. Match the actual heading
      change on level turns and preserve pace. Check release, coast and frame interpolation.
- [x] Held A and repeated F/R input can reduce and restore throttle before and after a break.
- [x] One break per run, continued steering, visible loss, damage reset and no missing distance.
- [x] Limited starter controls, sequential upgrade gains and free Play pitch parity at level 3.
- [x] Long climbs on a full save end in bounded play time. Powered-down wing runs stay aloft longer.
- [x] Holding S immediately after the first Controls upgrade never opens results above the surface.
- [x] A depleted run retains forward movement, and level 3 descends more gently without a nose snap.
- [x] Impact playback survives pause, settings, low frame rates and hidden tabs. Never auto-retry.
- [x] Flat course starter peak about 100 m, double tank about 200 m. Verify on Island 01 too.
- [x] Launch angle, throttle, propulsion and each control purchase change the game.
- [x] A flat start drops at level 0. The level-glide bonus can hold height. Coast ends deterministically.
- [x] Quit, retry, shop, pause, reload, finish and current run income verified.
- [x] Structure raises the threshold, recovery works, and a damaged run pays once at the end.
- [x] Original Play mode never touches career progress.
- [x] Both pad snapshots follow the slider and stay stationary until the run begins.
- [x] Cutting power preserves velocity and charge. Recharge is not automatic.
- [x] Runs continue until actual contact over lower ground and water.
- [x] Level glide keeps the initial climb and improves distance in the island regression case.

## Verification
Holding A for 1.5 seconds on a low-speed Controls 1 browser run showed 1.0 / 7 G
at 151 ft. It finished normally at 233 ft and paid $71. Automated tests cover the
one-decimal threshold, interrupted warnings, sustained high-speed turns, a full 9 G
score and uninterrupted travel after the single Structure upgrade. The sandbox keeps
its own independent readout.

An additional local sweep on Island 01 covered 3,584 runs across four levels each of
Fuel, Propulsion and Controls, two Structure states, four starting views and seven
input patterns. All runs ended. The meter peaked at 9 G. There were 23 breaks, all on
unprotected runs. None occurred during neutral, roll-only or gentle steering checks.

### Earlier checks before the one-time Structure upgrade
Flat-ground and Island 01 tests check starter and first fuel progression. The flat-ground tests
cover the approximate 100 m and 200 m bands. Island distances depend on the course.

All three commands matched Play for 120 ticks with held, reversed and released inputs.
The level-turn test compared motion, model rotation and pace on each tick.
On the local production build a Controls 1 run with A/D input finished at 331 ft,
paid $101 and showed three available upgrades.

### Earlier checks before the yaw and roll revision
The keyboard and session regressions exercise held A and F/R in both throttle modes.
In the browser after tip loss, F/R took throttle from 100% to 78% and back to 100%.
On High with Controls 1, the fin loss appeared with 100% throttle. F/R took it to 75%
and back to 100% with 32% fuel left. Results retained Fin lost, 135 m and +$135.
At level 3 the pitch command matched Play for 120 ticks including reversal and release.
An additional local sweep covered 2,112 simulated runs across 11 input patterns, four
control levels, three upgrade profiles, four launch settings and four viewports. It
included 704 damaged runs. No premature result, framing or reset failures were observed.

### Earlier checks before the pitch and damage revision
On the clean production preview, three 71 m runs paid $213. After the first $200 Controls
purchase, holding S from departure reached the surface at 34 m and paid $34 once. The old
keyboard test stopped 2.77 game units above the surface. The imperial preview showed 233 ft
for 71 whole metres and paid $71. On the wing test profile, the HUD showed 237 m at depletion
and the result showed 435 m and $870. The impact remained visible for about 2.5 seconds.

## Changelog
- 2026-12-12 — Replaced key-based effort with a movement-based arcade meter. The damage
  timer reads the same rounded value as the HUD. Verified the base and purchased limits.
- 2026-12-12 — Replaced forced sideways movement and recentering with gradual steering.
  Matched all three input responses at maximum Controls and interpolated motion and time.
- 2026-12-12 — Verified steering progression, visible part loss, throttle recovery and settlement.
- 2026-12-12 — Specified a single visible break, retained throttle and upgraded pitch parity.
- 2026-12-12 — Verified the held-key fix, continuous depletion, slower winged descent, bounded
  climbs, surface contact, impact playback and persistent stats in both unit systems.
- 2026-12-12 — Specified contact-only endings, the Structure coast, unpowered movement and results timing.
- 2026-12-12 — Implemented momentum and power-based movement. Removed scripted heights and the timer end condition. Adjusted level glide to preserve the climb.
- 2026-12-12 — Specified continuous game movement, visual angle feedback, a dedicated camera and control upgrade art.
- 2026-12-12 — Kept sandbox Play and all original models intact. Added the Structure challenge and a separate menu entry.
- 2026-12-12 — specified the original arcade career and authored curves.
