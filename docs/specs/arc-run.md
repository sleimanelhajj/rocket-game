# Distance Run

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `src/game/arc-defence.test.ts`, `src/game/new-vehicle-range.test.ts`, `src/render/missile/fleet.ts`, `src/config/arc-run.ts` (starter response, terminal pace and empty-tank pose), `src/sim/arc-run.ts` and `src/sim/arc-run.test.ts` (local controls, unlimited fuel, movement and display interpolation on long drops), `src/config/progression.ts`, `src/config/progression.test.ts`, `src/config/career.ts`, `src/game/player-input.ts`, `src/sim/world/craters.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/game/arc-mouse.test.ts`, `src/game/app.ts`, `src/game/mode-navigation.test.tsx`, `src/game/island-01.asset.test.ts`, `src/sim/world/{target-course,target-course.test}.ts`, `src/game/distance-goals.test.tsx`, `src/game/flight-history.test.ts`, `src/sim/world/course-roads.ts` |
| Depends on | [career](career.md), [controls](controls.md), [camera](camera.md), [screens](screens.md) |

## 1. Scope
New players join [the campaign](campaign-flight.md) at the first launch. Returning players use Distance Run.
Distance Run scales the horizontal course and adds a dedicated camera, sound and speed effects.
Use game motion in fictional units. No real vehicle parameters.

## 2. Run

Campaign runs collect [optional route rings](sky-rings.md) independently of distance. Interceptions keep earned ring cash and distance. The session retains the route separately from the next vehicle preview.

Read the [defence](base-defence.md) dodge as a share of the current control upgrade's full stick travel after applying any damage limit. A hard hold must remain possible with damaged controls, without restoring turn speed. Starter controls can dodge without changing their turn speed.

Bind the arcade defence challenge to the objective selected at launch. Only the [listed defended objectives](base-defence.md) qualify in campaign, preview or practice. Sandbox and other objectives never trigger it. Keep the chosen site for the flight even if the player changes markers. Advance the challenge on airborne simulation ticks, publish its phase to the HUD, freeze on pause and start idle on each retry. A defence catch ends the flight in the air with cause `defence`. Pay normal career distance earnings, with no ground damage, target credit or finale shield result.

Play or retry prepares the current hull. Campaign and practice supply full power automatically on launch and every flight tick. Ignore saved manual throttle settings. The angle persists between runs in
this session (0–85° relative to the horizon, whole degrees, default 27). Angle editing is locked after
departure. Both the launch button and the mapped launch action start a run. Flight controls affect
the current run only. Record peak horizontal displacement from spawn, never path length. Award on every
whole metre per career.md in normal career runs. Practice runs leave the saved career untouched.
Settle at an unprotected first Mach crossing, first contact, boundary exit, restart, quit or page exit.
Show the explosion or splash for 3.4 seconds of visible playback before presenting the final
distance and USD earned in the workshop. Results and purchases preserve the recorded flight,
run id and totals. Only a deliberate retry returns to the pad. Preserve paid upgrades across reloads.
Freeze simulation and pending results while paused or in settings. Show the current vehicle in the workshop.
On pagehide, bank only a partial career run. From flight, return via pause to the menu so a cached page cannot resume a closed run.
Use the latest 64 qualifying [impact craters](impact-craters.md) from the active history for subsequent ground contact. Expose the nonnegative height above the current surface as `ArcRun.altitudeM`.
Share this value between the HUD and [peak summary](flight-history.md) so collecting
statistics requires no extra HUD snapshots during simulation.

## 3. Distance Run movement

The 120 m opening objective replaces the former four-run pacing requirement.
Keep the wallet, flight settings and steering unchanged. Test that the nearer
first site is reachable and that a clear can happen before the previous benchmark.

At full power Sejjil doubles launch acceleration until 4.5 s. Sarmat uses 2.5×
until 3.8 s then 2× until 9.2 s. Allow temporary overspeed and lengthen
the flame while boosting. The 2× stage permits 1.65× cruise speed and
the 2.5× stage permits 1.8×. After burnout, apply extra horizontal damping of 0.0095/s per Propulsion level above 16 on Khorramshahr or above 18 on the staged vehicles. After separation bleed excess speed smoothly. A full tank should expire within the course
while leaving enough momentum to reach 12 km at maximum levels. In a finite campaign run, taper the available powered reserve over the last part of the course so the final 500 m are unpowered. Unlimited practice is exempt.

Use a 60 Hz arcade speed controller and interpolate the rendered pose. This is a fictional
game with a fixed score threshold of 340 m/s per Mach.
Use the [4× course](island-environment.md), its pad and surface for both play and display.
At cruise a tick covers up to 17 m. The boosted ceiling allows 30.6 m. Refine
a contact segment with 10 bisections and keep both snapshots on the final pose.

| Parameter | Value |
|---|---|
| Fuel | 4 seconds plus 0.3 per level through 8, 0.2 through 12 and 0.1 thereafter, 10 at level 40 |
| Speed cap | Round `42 × (1020 / 42) ^ (level / 40) + max(0, 8 − abs(8 − level))` to a whole m/s |
| Controls unlocks | Pitch at 1, quicker turns every two levels through 12, vertical fins at 14, improved glide at 28, full command response at 40 |
| Structure | Base 7 G, first purchase permits Mach 1, second raises the game limit to 9 G |
| Turn warning | Scale from 1 to 9 with actual steering and speed from 180 to 600 m/s. One break after 0.8 s continuously above limit |
| Automatic power | Smoothly approach the current speed cap from rest. Response goes from 0.85 to 0.22 per second with level. Ease ignition over 0.5 s |
| Coast | Retain heading and vertical movement. Ease speed toward a low falling pace. Never snap to a downward pose or stop in the air |
| Long descent | In an extended unpowered fall, settle at 120–420 game m/s downward regardless of the speed at cutoff |

Keep the launch angle as the starting direction. Each tick starts with the previous motion.
Bias the direction downward gradually according to the vertical and horizontal components.
Avoid large rotations near zero speed. No instant loss of climb on power cut or exhaustion.
At the crest an intact wing eases toward level under power and descends slowly on coast.
Fade the wing benefit over time to ensure contact. Empty tanks cannot restart. Use existing
command smoothing and ceilings, progressive authority at every purchase and matching local
input response at the final level. Preserve the heading after a turn. On the first sustained overload
keep the existing temporary cosmetic loss, reduce steering to 20% for a surface or 80%
for the tip and suppress the wing bonus. Tip loss also cuts speed. Clear damage on retry.

The following partial-power cases apply only to low-level simulation tests. The [player controls](controls.md) expose no speed hold or engine cut.

With low inputs, ease toward a departure speed of up to 6 m/s at a rate of 0.18 per second.
From 6 m/s, hold speed at 48–52% throttle with fuel available and an intact tip.
A level wing holds height under balanced power.
Above the hold band, response scales with the excess over half. On initial release ease at 0.125/s toward
45% of the speed at release on the first two vehicles and 50% thereafter. Let a near-stationary descent pick up up to 6 m/s of falling
speed to avoid an indefinitely suspended avatar. Use a 10-unit downward bias when idle,
6 / (1 + 0.06 × Fuel level) under power, with a speed denominator of at least 23 and
minimum angular drift 0.045 per second. Tomahawk and all subsequent vehicles retain glide. Hold winged descent near 6 m/s at idle for five seconds, six at Controls 28, then fade the bonus over two seconds. Steer the glide transition at 1.9/s.

After two continuous seconds of unpowered descent, blend from the initial coast into
terminal descent over two seconds with a cubic smoothstep. Climbing, applying power
or having an active wing glide resets the timer. Preserve the wing benefit
and its two-second fade before counting. Idle and empty fuel share the same glide timing.

Damp horizontal travel exponentially at 0.007/s with glide or 0.016/s otherwise. Ease vertical motion toward a downward pace of 120 game
m/s plus 7.5 per Propulsion level at 0.25 per second. At level 40 this gives 420 m/s.
The curve keeps early upgrades below the first Mach threshold even on the longest
drop and lets the longest max-level climb finish within 210 seconds. The Structure
purchase has no effect on the pace. Limit any increase in downward speed in this new motion to
10 game m/s per second. After tip loss retain 40% of the usual pace, giving a
48–168 m/s downward pace. These are game pacing choices. Preserve heading, align the
movement orientation to the blended motion and keep the HUD speed and actual motion in sync.
In simulation tests, reapplying power uses the current speed and releasing it starts a new coast.

Starter pitch, roll and yaw shares are 31%, 30% and 36%. Each pair of levels through 12 adds four percentage points of roll and 3.5 of yaw. From the first unlock pitch interpolates from 64% to full over the 40 levels. From the second hardware unlock
yaw and roll use the same rule starting at 58%. A visible player-caused turn at 86% of
the stronger intact pitch or yaw rate fills the turning component. Multiply by the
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
The fixed Mach threshold and destructive crossing are game rules.

### 3.1 Local pitch and yaw

At every Controls level, raw simulation commands follow the displayed roll. Desktop cursor steering compensates for bank before applying those commands. A quarter roll turns pitch
into a sideways input and yaw into a vertical input. A half roll reverses both. Rotate
all three local commands together. Use pitch and yaw response 15/s with a 10% starter bonus, and 24/s on release. Roll keeps 8/s and 18/s. In fleet order, handling multipliers are 1, 1.14, 0.91, 0.97 and 0.86. Propulsion response multipliers are 1, 1.08, 1.2, 0.91 and 0.96. Authority grows from rest to 22 m/s. Preserve the existing turn allowance through 180 m/s. From 180 to 600 m/s blend smoothly to 1.2 radians/s for pitch and yaw, with response rising to 20/s and release to 26/s. Keep mouse smoothing and centre precision. At top speed, half a second at 60% of mouse radius should turn the first vehicle with full Controls at least 10 degrees and remain safe when sustained. Roll permits 2.2 radians/s at full authority. Keep automatic motion in world space. Roll alone must preserve the path and score 1 G.
Use the resulting orientation as the base pose, the forward direction for movement and the
original local commands for the fin animations. Avoid a sudden flip at vertical.

### 3.2 Practice fuel

Each new run takes an optional sixth constructor argument `unlimitedFuel`, default false.
When enabled the tank stays full, including in the HUD. Automatic power continues past the ordinary tank duration. The option grants no other benefits. The session owns the practice controls and isolates the save.

### 3.3 Empty-tank descent pose

Keep the nose aligned with the flight path through empty-tank descent, including
near vertical falls, rolls and damage. Preserve steering, interpolation and contact.

### 3.4 Vehicle handoffs

On Island 01 compare each capped vehicle with its successor at inherited levels
plus one Fuel purchase. Neutral full-power flights should gain whole metres at
matched launch angles with clear terrain and room below the 12 km limit.
Preserve distinct steering, staged boosts and the maximum build's reach.

### 3.5 Chapter 2 flight

The optional eighth constructor argument `drone` selects the [second fleet](desert-front.md).
Use [individual departures](drone-departures.md) and the six fictional handling, speed
and endurance values in `src/config/drone-airframes.ts`. Scale fuel use and natural drift
with travel speed while steering, run age, damage, defence and replay use real seconds.
Display actual world velocity. Use longer endurance in place of staged boosts.

Start the FPV level on the pad and rise vertically before accelerating forward.
Keep the Shahed on the shared rail. Start wheeled aircraft level on the runway facing
negative Z with the wheels resting on the surface. Roll less than 55 m, then ease
into the selected climb angle before handing over to normal steering. The slider
changes the intended climb without rotating a parked aircraft. Record the actual
departure pose for interpolation and replay. Check starter progression, capped range
at 27° for each aircraft and the full 12 km course on Island 01.

Only the MQ-9 (index 2) accepts `releasePayload()` after liftoff, once per run.
Expose readiness as `canReleasePayload`.
Return true on success and expose `payloadReleased` for display. Ease travel back to
normal speed after release, continuing the same run with its remaining fuel.

## 4. Acceptance
- [x] Check all four vehicle handoffs at each whole degree from 0 through 85.
      Allow ties at 0 through 4 where both vehicles can hit the same nearby rise.
      Require a whole metre of improvement from 5 through 85.
      At 27 degrees, the four measured pairs on Island 01 were 669 to 972 m,
      2222 to 2280 m, 4558 to 6073 m and 9951 to 12000 m.

- [x] Verify a smooth empty-tank pose across all four stages, bank, damage, interpolation,
      pause, impact and retry. Verify that powered travel remains unchanged.
- [x] Check local banked pitch, yaw and mixed inputs in both roll directions and inverted.
- [x] Verify unrolled controls, roll alone, held input near vertical and release after rolling.
- [x] Verify automatic power, unlimited practice fuel and ordinary depletion.
- [x] Verify smooth convergence from above and below the terminal pace, including an idle drop,
      an empty tank, a winged glide and restored power. Preserve the short-run behaviour.
- [x] Check all 40 upgrade steps and exhaustion. Exercise partial power, speed hold and restarts only in simulation tests.
- [x] Show a gradual arc following power cuts while climbing or level and a longer winged glide.
- [x] Confirm the highest unboosted speed approaches Mach 3 and straight movement stays at 1 G.
- [x] Test protected and unprotected crossings, including delayed results, payment and retry.
- [x] Verify slow, gentle, sustained and interrupted turns, damage recovery and command parity.
- [x] Keep camera framing, pad artwork, explicit retry and menu exit.
- [x] Exercise the 4× island with real level data and measure career pacing.

The following verification notes record earlier builds. References to manual power controls and previous course lengths are historical.

## Verification of high-speed steering

2026-12-18 · Implemented and tested across all five vehicles in src/game/arc-mouse.test.ts. Convert cursor directions to local commands before simulation so right remains right in the level chase view during a bank. Keep touch and raw simulation commands bank-relative. Aim for a reversal within 100 ms for every vehicle even with starter controls.

In the previous tuning at 992 m/s with Controls 40 and Structure 1, the fixed-step test held the default mouse
at 60% radius horizontally. In half a second the turn increased from 3.4° to 11.6°
and lateral travel from 11.7 m to 43.3 m. After 1.5 seconds the new run held 2.9 G
and remained intact. The previous run had already lost a control surface.
Moving to the opposite side reversed the turn in six ticks (100 ms).

## Verification of empty-tank descents

On 2026-12-13, a 60 Hz replay with extra height compared the display pose after 60 seconds
of falling. Before the change every model pointed 90° below horizontal. The new starter
showed 78°, the first fin pair 70°, both pairs 62° and the wing 50° at Controls 28 and 40.
All five runs kept the same measured downward speed of 120 game m/s at Propulsion 0.
The largest change per tick stayed below 0.02 radians in each replay. All 96 tests across
the movement, session and Distance Run camera suites passed.

## Verification of banked controls and practice fuel

On 2026-12-12 all 51 movement tests passed. Six matching starting poses at level 40
Controls compared the next full-power rotation to the reference within 0.0000001 radians on a
level glide. A separate five-second sequence left a vertical climb with no single
frame rotating by 0.05 radians or more at 60 Hz. Unlimited fuel kept a starter tank
full for six seconds, then allowed speed hold, a power cut and a restart. The ordinary
tank was empty by six seconds.

## Verification of terminal descent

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
48.60 seconds. The production preview also covered a phone-sized viewport. See [pacing](career.md) and [course timing](graphics-settings.md) for separate measurements.

## Verification before the 40-level revision
Holding A for 1.5 seconds on a low-speed Controls 1 browser run showed 1.0 / 7 G
at 151 ft. It finished normally at 233 ft and paid $71. Automated tests cover the
one-decimal threshold, interrupted warnings, sustained high-speed turns, a full 9 G
score and uninterrupted travel after the single Structure upgrade.

An additional local sweep on Island 01 covered 3,584 runs across four levels each of
Fuel, Propulsion and Controls, two Structure states, four starting views and seven
input patterns. All runs ended. The meter peaked at 9 G. There were 23 breaks, all on
unprotected runs. None occurred during neutral, roll-only or gentle steering checks.

### Earlier checks before the one-time Structure upgrade
Flat-ground and Island 01 tests check starter and first fuel progression. The flat-ground tests
cover the approximate 100 m and 200 m bands. Island distances depend on the course.

All three commands matched the reference for 120 ticks with held, reversed and released inputs.
The level-turn test compared motion, model rotation and pace on each tick.
On the local production build a Controls 1 run with A/D input finished at 331 ft,
paid $101 and showed three available upgrades.

### Earlier checks before the yaw and roll revision
The keyboard and session regressions exercise held A and F/R in both throttle modes.
In the browser after tip loss, F/R took throttle from 100% to 78% and back to 100%.
On High with Controls 1, the fin loss appeared with 100% throttle. F/R took it to 75%
and back to 100% with 32% fuel left. Results retained Fin lost, 135 m and +$135.
At level 3 the pitch command matched the reference for 120 ticks including reversal and release.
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

- Verified that a damaged flight can still dodge at full input while surface steering stays capped at 20%.

- Verified the longer scan and dodge in the session tests, including pause and retry.

- 2026-12-19 — Verified optional [ring](sky-rings.md) pay through mission clear, miss and replay.

- 2026-12-19 — Added the airfield and Iron Gate defence challenge to eligible flights. Verified starter evasion, airborne failure, distance payout, practice selection, previews, sandbox exclusion, pause and retry.

- Preserved glide on later vehicles and scaled coast drag with Propulsion. Verified all 344 matched launches and the 12 km ceiling. Removed the nose-up animation on empty so the model and replay follow the flight direction.

- Early Controls pairs increase yaw and roll. Existing fin, wing and maximum response milestones remain in place.

- 2026-12-19 — Distinguished automatic session power from simulation inputs and documented crater contact.

- Increased early Fuel gains and Propulsion speed for the opening objectives. Speed rejoins the original curve at level 16 and Fuel at 20.

- Implemented and verified staged acceleration and a shorter tank for the 12 km island.

- The compact campaign uses the 10× terrain with a 30 km finale. Vehicle flight limits remain unchanged.

- 2026-12-18 — Implemented banked steering, per-vehicle handling, idle carry and the bounded glide. Tomahawk has the glide benefit from purchase. Idle ascent tapers after one second. The grace period for sinking is eight seconds with glide and three otherwise.
- 2026-12-15 - Restore the fixed-step behaviour from 4870145. Keep Distance Run as the sole playable route.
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
- 2026-12-12 — specified the original arcade career and authored curves.
