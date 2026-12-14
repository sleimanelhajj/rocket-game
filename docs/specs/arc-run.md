# Distance Run · optional arcade mode

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `src/config/arc-run.ts` (starter response, coast pacing and visual follow), `src/sim/arc-run.ts` and `src/sim/arc-run.test.ts` (local controls, unlimited fuel, movement and display interpolation on long drops), `src/config/progression.ts`, `src/config/progression.test.ts`, `src/config/career.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/game/app.ts`, `src/game/mode-navigation.test.tsx`, `src/game/island-01.asset.test.ts`, `src/sim/world/{target-course,target-course.test}.ts`, `src/game/distance-goals.test.tsx`, `src/game/flight-history.test.ts`, `src/sim/world/course-roads.ts` |
| Depends on | [career](career.md), [controls](controls.md), [camera](camera.md), [screens](screens.md) |

## 1. Scope
Select Distance Run from the existing main menu to enter a one-rocket arcade career.
Play still starts the original sandbox. Both modes share the original rocket, launcher and island assets.
Distance Run scales the horizontal course and adds a dedicated camera, sound and speed effects.
Use game motion in fictional units. No real vehicle parameters.
The existing sandbox continues to run independently.

## 2. Run
Start in the garage. Play or retry resets the gate and throttle. The angle persists between runs in
this session (0–85° relative to the horizon, whole degrees, default 20). Angle editing is locked after
departure. Both the launch button and the mapped launch action start a run. Flight controls affect
the current run only. Record peak horizontal displacement from spawn, never path length. Award on every
whole metre per career.md in normal career runs. Practice runs leave the saved career untouched.
Settle at an unprotected first Mach crossing, first contact, boundary exit, restart, quit or page exit.
Show the explosion or splash for 2.5 seconds of visible playback before presenting the final
distance and USD earned over the impact scene. Results and purchases preserve the final pose,
run id and totals. Only a deliberate retry returns to the pad. Preserve paid upgrades across reloads.
Freeze simulation and pending results while paused or in settings. Show the original launch view in the garage.
On pagehide, bank only a partial career run. From flight, return via pause to the menu so a cached page cannot resume a closed run.
Expose the existing nonnegative height above the current surface as `ArcRun.altitudeM`.
Share this value between the HUD and [peak summary](flight-history.md) so collecting
statistics requires no extra HUD snapshots during simulation.

## 3. Distance Run movement

The 350 m course revision replaces the former four-run pacing requirement.
Keep the wallet, flight settings and steering unchanged. Test that the nearer
first site is reachable and that a clear can happen before the previous benchmark.

Use a 60 Hz arcade speed controller and interpolate the rendered pose. This is a fictional
game with a fixed score threshold of 340 m/s per Mach. Keep the sandbox simulation untouched.
Use the [20× course](environment-sandbox.md), its pad and surface for both play and display.
At 1,020 m/s one ordinary tick travels at most 17 m on the 200 m terrain grid. Refine
a contact segment with 10 bisections and keep both snapshots on the final pose.

| Parameter | Value |
|---|---|
| Fuel | 4 + 0.8 seconds per level of full power, 36 at level 40 |
| Speed cap | Round `42 × (1020 / 42) ^ (level / 40)` to a whole m/s |
| Controls unlocks | Horizontal fins at 1, vertical fins at 14, wing at 28, full Play command response at 40 |
| Structure | Base 7 G, first purchase permits Mach 1, second raises the game limit to 9 G |
| Turn warning | Scale from 1 to 9 with actual steering and speed from 180 to 600 m/s. One break after 0.8 s continuously above limit |
| Full throttle | Smoothly approach the current speed cap from rest. Response goes from 0.85 to 0.22 per second with level. Ease ignition over 0.5 s |
| Balance | Hold 50% to keep current speed above a small departure speed. Below that setting slow down. Empty and idle use the same coast |
| Coast | Retain sideways and forward movement while descending. Never snap to a downward pose or stop in the air |
| Long descent | In an extended unpowered fall, settle at 120–420 game m/s downward on a long neutral drop, with separate horizontal carry |

Keep the launch angle as the starting direction. Each tick starts with the previous motion.
Bias the direction downward gradually according to the vertical and horizontal components.
Avoid large rotations near zero speed. No instant loss of climb on power cut or exhaustion.
At the crest an intact wing eases toward level under power and descends slowly on coast.
Fade the wing benefit over time to ensure contact. Releasing throttle saves charge and
reapplying it works while fuel remains. Empty tanks cannot restart. Use existing Play
command smoothing and ceilings, progressive authority at every purchase and matching local
input response at the final level. Preserve the heading after a turn. On the first sustained overload
keep the existing temporary cosmetic loss, reduce steering to 20% for a surface or 80%
for the tip and suppress the wing bonus. Tip loss also cuts speed. Clear damage on retry.

With low inputs, ease toward a departure speed of up to 6 m/s at a rate of 0.18 per second.
From 6 m/s, hold speed at 48–52% throttle with fuel available and an intact tip.
This gives keyboard and touch players room to reach the middle setting.
A level wing holds height under balanced power.
Above the hold band, response scales with the excess over half. Below it, with
power still available, retain the existing arcade slowing and wing behaviour.
When the tank empties or the player cuts power, carry both horizontal components
forward with gradual slowdown. Never rotate the entire motion straight down on a
timer. A neutral vertical fall stays vertical. A steering input can leave it in
either direction. The downward component alone settles toward the existing game
pace, 120 plus 7.5 per Propulsion level, reduced after tip loss. The early wing
glide still lasts six seconds and eases out over two. No free speed on cutoff,
no endless climb under held input and no automatic change in a neutral heading.
Keep the speed shown on the HUD equal to the length of the actual movement.
Resume power from the current motion without resetting the direction. Near zero
throttle, blend continuously toward coasting so a tiny slider change cannot
switch a steep descent back to a forced vertical path. Keep power at and
above the speed-hold band on the standard powered path.

Keep steering independent of the throttle slider, remaining charge and engine
sound. At a given speed, control level, damage state and input history, use
the same local commands at full, partial, idle and depleted power. Use the
existing Play speed response at a single reference weight. Soften very slow
inputs close to rest. Preserve the existing upgrade shares and banked axes.

At Controls 0, increase game input response by 10% on all three axes and raise
the pitch share from 15% to 15.5%. Keep the roll share at 15% and yaw at 0.12/0.65
so buying the first unlock never lowers either ceiling. Leave every purchased
level and Play unchanged. From the first
unlock pitch interpolates from 64% to full over the 40 levels. From the second unlock
yaw and roll use the same rule starting at 58%. For the turn meter, 0.14 radians of
player-caused heading change per second fills the turning component. Multiply by the
speed fraction and square to compute the share of the eight points above baseline.

The G meter is a rounded, bounded **game score** for a visible change of direction due to
steering. Neutral arcs, roll alone, straight high speed and coasting score 1. The Mach event
does not add arbitrary G. When actual speed crosses 340 for the first time, set crossedMach.
Without the first Structure purchase, end the run in the air, play the explosion, settle
once and show an explanatory result. With protection continue and play the crossing
feedback once. The second purchase covers the full meter. See [speed cues](speed-effects.md),
[game audio](run-audio.md), [HUD](hud.md) and [career](career.md).

For background see [NASA on balanced forces](https://www.grc.nasa.gov/WWW/K-12/BGP/motion.html)
and the [FAA on turn loads](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/11_afh_ch10.pdf#page=2).
A real turn's load depends on how the path changes. Speed alone does not require more load.
The 50% hold, fixed Mach threshold and destructive crossing are game rules.

### 3.1 Local pitch and yaw

At every Controls level, steering follows the displayed roll. A quarter roll turns pitch
into a sideways input and yaw into a vertical input. A half roll reverses both. Rotate
all three local commands together in the same order and direction as Play. At maximum
Controls and full power, check the actual change in orientation against Play at equal
starting pose, speed, reference weight and input history. Preserve the existing powered glide and
launch behaviour. Keep automatic motion in world space. Roll alone must preserve the path and score 1 G.
Use the resulting orientation as the base pose, the forward direction for movement and the
original local commands for the fin animations. Avoid a sudden flip at vertical.

### 3.2 Practice fuel

Each new run takes an optional sixth constructor argument `unlimitedFuel`, default false.
When enabled the tank stays full, including in the HUD. The throttle still controls
power, speed hold and coast. Zero throttle cannot launch and can still cut the engine.
Restoring throttle works after the ordinary tank duration. The option grants no other
benefits. The session owns the practice controls and isolates the save.

### 3.3 Coasting pose

Use the latest movement direction for the coasting animation in still game air.
Include both horizontal axes, even after yaw or roll. An intact fin upgrade
should settle the nose onto a changing path faster than a bare or damaged body.
No permanent upward display offset. Track rotation continuously through the crest,
including a nearly stationary turnaround, and preserve the player's bank. Use
the same displayed orientation for interpolation, the camera and new ghosts.
Keep the launch, pause, contact and retry behaviour. These are game animation
rules with no real airflow or component simulation.

## 4. Acceptance
- [x] Recheck the existing island progression with a range of starting poses. Retain the
      210-second landing check for the previous behaviour (release pitch at depletion).
      Also run sustained pitch through landing. Steering now continues beyond depletion,
      so an actively steered flight may last longer. Do not end either test in midair.
- [x] Check horizontal carry, vertical falls and recovery, slow and fast steering,
      manual idle, partial power, empty fuel, damage and visual alignment.
- [x] Compare banked pitch, yaw and mixed inputs with Play in both roll directions and inverted.
- [x] Verify unrolled controls, roll alone, held input near vertical and release after rolling.
- [x] Verify practice fuel, manual throttle cuts and restarts, and unchanged ordinary depletion.
- [x] Verify smooth convergence from above and below the terminal pace, including an idle drop,
      an empty tank, a winged glide and restored power. Preserve the short-run behaviour.
- [x] Check all 40 upgrade steps, partial power, a steady-speed setting, restarts and exhaustion.
- [x] Show a gradual arc following power cuts while climbing or level and a longer winged glide.
- [x] Confirm the highest speed approaches Mach 3 and straight movement stays at 1 G.
- [x] Test protected and unprotected crossings, including delayed results, payment and retry.
- [x] Verify slow, gentle, sustained and interrupted turns, damage recovery and Play command parity.
- [x] Keep camera framing, pad artwork, mode switching, explicit retry and the original sandbox.
- [x] Exercise the 20× island with real level data and measure career pacing.

## Coasting checks on 2026-12-13

Two 60 Hz game replays started with extra clearance and the same 568.76 game m/s
horizontal speed at depletion. Both coasted with neutral input. Values below
are the horizontal speed shown by the replay in game m/s.

| Time on empty | Controls 14 before | Controls 14 now | Controls 40 before | Controls 40 now |
|---|---:|---:|---:|---:|
| 20 s | 11.84 | 245.92 | 64.77 | 262.05 |
| 40 s | 0.08 | 145.57 | 0.44 | 176.55 |
| 80 s | 0.00 | 51.45 | 0.00 | 82.57 |

Checked equal local command response at fixed speed under full, half, quarter,
idle and empty power. Tested both directions out of vertical, continued banked
steering and smooth visual recovery. The animation uses the existing
[Three.js quaternion interpolation](https://threejs.org/docs/pages/Quaternion.html).
The browser comparison showed the winged pose at 20 and 40 seconds, a vertical
idle fall and an input at idle. The production practice run showed COAST with
0% fuel, then completed at 4,221 m with no payout.

On Island 01, releasing the held pitch at depletion retains the previous
210-second check. Holding pitch throughout the descent now extends these
extreme tests to roughly 12 minutes. Both sets of tests end at terrain.
The starter progression regression checks 36 initial poses because the
previous six no longer sample an early clear on this path. The first
award remains reachable before the fourth attempt. Prices and rewards are unchanged.

## Previous empty-tank display checks (superseded)

On 2026-12-13, a 60 Hz replay with extra height compared the display pose after 60 seconds
of falling. Before the change every model pointed 90° below horizontal. The new starter
showed 78°, the first fin pair 70°, both pairs 62° and the wing 50° at Controls 28 and 40.
All five runs kept the same measured downward speed of 120 game m/s at Propulsion 0.
The largest change per tick stayed below 0.02 radians in each replay. All 96 tests across
the movement, session and Distance Run camera suites passed.

## Verification of banked controls and practice fuel

On 2026-12-12 all 51 movement tests passed. Six matching starting poses at level 40
Controls compared the next full-power rotation to Play within 0.0000001 radians on a
level glide. A separate five-second sequence left a vertical climb with no single
frame rotating by 0.05 radians or more at 60 Hz. Unlimited fuel kept a starter tank
full for six seconds, then allowed speed hold, a power cut and a restart. The ordinary
tank was empty by six seconds.

## Previous terminal descent checks (superseded)

On 2026-12-12 all 62 tests across the movement, run session and Island 01 suites passed.
Fixed-step tests used additional vertical clearance to observe long drops. At 80 seconds
after depletion, the replay measured the following downward speeds.

| Propulsion | Cutoff speed | Downward pace | Crossed Mach 1 |
|---|---:|---:|---|
| 0 | 40.28 m/s | 120.00 m/s | No |
| 16 | 134.15 m/s | 240.00 m/s | No |
| 26 | 270.21 m/s | 315.00 m/s | No |
| 40 | 573.82 m/s | 419.98 m/s | Yes, while powered |

On the original Island 01 course data in Distance Run, a fresh career reached 73 m.
The default start with maximum flight upgrades reached 40,991 m after 48.83 seconds.
All four held-climb checks ended on the surface in 201–206 seconds.

## Verification of the 40-level revision before terminal descent

On 2026-12-12, the production preview showed the following outcomes on Island 01.
The higher-level checks used isolated profiles with base Income. The full automated suite
passed 674 tests, including coast, hold, save migration, overspeed and damage recovery.

| Profile | Result | Earned |
|---|---|---:|
| Fresh career | 73 m at ground contact | $7 |
| Mach crossing without a shield | 330 m, airborne explosion with a dedicated result | $33 |
| Protected with maximum Fuel, Propulsion and Controls | 41,099 m, HUD at 1,020 m/s and Mach 3.00 with 1.0 G in straight flight | $4,109 |

A separate fixed-step replay of the last case peaked at 1,019.61 m/s and ended after
48.60 seconds. The production preview also covered a phone-sized viewport and returning
to Play. See [pacing](career.md) and [course timing](graphics-settings.md) for separate measurements.

## Verification before the 40-level revision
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

- 2026-12-14 · See [Highland Drive and sky rings](highland-drive.md) for the driving mode, optional arcade objectives and graphics updates.
- 2026-12-13 — Verified speed-based steering, horizontal carry and a smooth nose
  animation on empty and idle. Checked a vertical reversal, bank, damage, near-idle
  continuity, power restoration and the production practice flow.
- 2026-12-13 — Specified speed-based arcade controls and a moving coast pose for both idle and empty runs.
- 2026-12-13 — Verified the closer first site and updated the elevation for contacts along the roads.
- 2026-12-13 — Implemented a 10% faster starter response and a 15.5% pitch share.
  Verified the first unlock retains its fourfold gain in the existing input test.
- 2026-12-13 — Specified a modest increase in starter controls only.
- 2026-12-13 — Shared the existing altitude reading between the HUD and peak statistics.
  Tested a full run over an elevated surface and checked the final reading.
- 2026-12-13 — Implemented [course contacts](target-course.md) and exposed the visible orientation for [replay](flight-history.md). Verified high-speed crossings, missed props and separate hangar bays.
- 2026-12-13 — Specified optional [course](target-course.md) contacts in the fixed step.
  They end the run once and reuse the existing ground impact. Flight controls are unchanged.
- 2026-12-13 — Implemented and checked the display pose independently of motion, including banking, a damaged wing, pause, contact, retry and a manual restart.
- 2026-12-13 — Specified a gentler display pose during long empty-tank falls, with increasing offsets for the two fin stages and wing.
- 2026-12-12 — Implemented and tested roll-relative steering and optional unlimited fuel for practice.
- 2026-12-12 — Implemented the terminal descent transition and verified idle, depletion,
  steady downward motion, glide, resumed power and the longest existing island runs.
- 2026-12-12 — Revised the terminal pace to scale with the build after the longest Island 01 run exceeded its time budget.
- 2026-12-12 — Specified a bounded long descent after initial coasting or the wing glide.
- 2026-12-12 — Implemented and checked the new speed curve, hold, coast, crossings, results and scaled island.
- 2026-12-12 — Specified the larger course, gradual speed, coast, crossing and two Structure tiers.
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
