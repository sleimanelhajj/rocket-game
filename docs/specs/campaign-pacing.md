# Island campaign timing

Status — verified by simulation · Stage 1 · Human playtest pending

Owner files — `src/config/{career,progression,progression.test,campaign-regions}.ts`, `src/game/{campaign-pacing.test,campaign.test,career,career.test,arc-session}.ts`, `src/sim/{arc-run,base-defence}.ts` and `src/ui/app-shell/app-shell.test.tsx`.

## Contract

Measure all 23 clears at 70% accuracy on reachable attempts. Start fresh,
use normal fuel and count misses through landing or course exit. Include
30 seconds per optional video. Exclude daily rewards and incoming waves.
Require every upgrade before buying the next vehicle. Require Sarmat for
the last three missions and Warhead 40 plus $5,000 for nuclear equipment.

Keep the opening prices and reach radar within ten attempts. Reduce the
Sejjil wait from 15 launches to at most 11 without videos. Limit each of
the final three objectives to three launches including misses.

## Model and results

At 60 Hz, fly at automatic full power from the default launch angle. Count an
approach once it reaches the active objective’s range with the necessary
equipment. Use the moving scout and convoy distances and the 10.5 km victory marker.
Miss approaches one, four and seven in every ten and fly each miss to its end.
Iron Gate takes two hits unless Warhead has reached 40.

Allow 14 seconds for the intro, six for the flyover, four between attempts,
3.4 for ordinary impacts, one for victory and thirteen for the ending. Briefings
take three seconds for equipment, 4.5 for command sites or five for plot clips. The two Voss calls run for 6.113 and 5.761 seconds.
The quick estimate includes all shopping in the four seconds between launches.
The standard estimate adds one second per paid purchase to account for selecting
and buying individual levels. Aim for roughly 30 minutes without videos and
20–25 with eight videos.

Buy the cheapest available level, then each new vehicle. On Sarmat the model
chooses Fuel, Propulsion and Warhead to 40 in that order before buying nuclear
equipment. Only Warhead 40 is required for that purchase. The video route takes
two permanent upgrade rewards with each of the first four vehicles. These include
the extra distance payout. The eight videos take four minutes in total.

| Videos | Attempts | Vehicle purchase attempts | Paid purchases | Quick minutes | Standard minutes |
|---:|---:|---|---:|---:|---:|
| 0 | 52 | 13, 24, 32, 43 | 222 | 24.14 | 27.84 |
| 8 | 40 | 8, 15, 20, 28 | 178 | 21.89 | 24.85 |

These are modeled estimates. Range credit skips [direct hits and protected buildings](campaign-playability.md), defence encounters, optional ring earnings and cumulative crater damage. Distance supplies $85,265 of $87,487 before video bonuses on the unaided route and $82,881 of $85,103 on the eight-video route. Steering, retries and shopping speed can change human completion times.

At five-degree launch intervals the five capped vehicles reached 1,060, 2,673,
4,692, 9,961 and 12,000 m respectively. Sarmat’s furthest powered sample
was 11,141 m. Separate fixed-step tests fly the first three sites and confirm
a finite-fuel win on the real course from the default pad.

## Voss campaign steering review

Three simulated pilots completed all 23 missions in each scenario. These
are scripted flights with modeled shopping and viewing time. The small
sample measures sensitivity to steering choices. It cannot estimate
human completion rates. The timing limits above apply to the range test.

| Defence layout | Videos | Launches by seed | Standard minutes by seed | Sarmat purchase after launch | Evaded / intercepted across runs |
|---|---:|---|---|---|---|
| Original three sites | 0 | 71, 86, 82 | 30.78, 35.14, 33.34 | 48, 48, 48 | 10 / 14 |
| Seven sites before damage fix | 0 | 82, 87, 88 | 34.17, 35.61, 34.95 | 48, 48, 48 | 28 / 24 |
| Final seven sites | 0 | 68, 69, 71 | 30.27, 30.53, 30.30 | 48, 48, 48 | 32 / 0 |
| Final seven sites | 8 | 59, 59, 56 | 29.60, 29.03, 27.77 | 30, 31, 33 | 27 / 0 |
| Final, omit dodge every third launch | 0 | 68, 69, 71 | 30.20, 30.48, 30.30 | 48, 48, 48 | 28 / 4 |

The [defence revision](base-defence.md) added encounters on missions
11, 13, 18 and 20 and changed scan and warning times. Counts omit flights
that cleared the altitude check or ended before the encounter resolved.
All 24 unaided interceptions in the intermediate build occurred with
structural damage. The final build scores the hold against available
steering travel. An ordinary aiming correction may itself satisfy the
hold. Omitting deliberate dodges every third launch cost four flights
across the three seeds but left total attempts unchanged.

### Where time went

- **Opening and vehicles.** Radar cleared by launch 10 in every run.
  Unaided pilots needed 15–16 launches between Sejjil and Sarmat, above
  the range model's 11. Short flights cut income. Ring earnings were only
  $880–910 of $127,126–134,860 in final unaided runs with deliberate dodges.
- **Mission 11.** Following the marker from launch at 27° stalled three
  pilots for 12 attempts each on both layouts. Of those 36 flights, 30
  original and 33 revised ended on the ground at 4.6–5.35 km, near the
  ridge. A 65° launch with aiming delayed to 38% of target range cleared
  the site first try in every completed run. Test a steep approach hint
  after repeat terrain impacts.
- **Late precision.** On the final route Alderwick took 12, 12 and 6
  attempts without videos and 19, 12 and 6 with videos. One unaided pilot
  also needed 18 attempts at Lochside. Check direct-hit feedback at
  Alderwick and approach visibility at Lochside. Each of the last three
  missions took at most two attempts. Keep prices stable until human
  tests separate shopping delays from aiming difficulty. Video rewards
  saved only 0.67–2.53 minutes in these paired runs.

### Simulation method

An ad hoc in-memory script used the test island, career store and spending
policy above, finite fuel, 60 Hz ArcRun collisions, active objective pieces,
mission rules, ring crossings, persistent damage and craters. Equip nuclear
for the outer zone. Use the opening test's centered 90° virtual camera and
update steering every eight frames. Divide marker error in percentage points
by six and clamp each axis to ±1. Add independent per-axis aim bias up to
1.8 points per flight and jitter up to one point per correction. Draw signed
uniform errors from the 32-bit recurrence `x = 1664525x + 1013904223`,
starting at 10,000 times seed (1–3) plus launch number. Hold full positive
yaw after 0.4 seconds of incoming warning until resolved.

Start at 27° and aim immediately for the first two missions. Through mission
10 add upward bias of marker distance in metres divided by 180, capped
at 22 points. Start aiming on missions 3–10 at 60%, 75%, 85% or 95% of
range on successive attempts, repeating and aiming immediately every third
try. From mission 11 remove upward bias. Use the steep approach above for
11. From 12 cycle through launch angle and steering start pairs on retries
at each site — 38°/25%, 50°/15%, 27°/33%, 27°/40%, 27°/25%, 15°/33%,
38°/40%. Changing retry counts shifts later random draws, so differences
between runs include subsequent steering errors.

## Reproduction of the range model

In PowerShell run the following from the repository root.

```powershell
$env:CAMPAIGN_REPORT = '1'
npm test -- src/game/campaign-pacing.test.ts --reporter=verbose
```

## Changelog

- 2026-12-20 — Rechecked range timing and compared scripted Voss flights before and after the defence revision. Added terrain, precision and economy findings. No balance changes in this review.

- 2026-12-19 — Verified the 23-objective campaign across five regions. Existing prices and rewards remain unchanged. The new hangar adds $112.

- Include the $112 Maintenance hangar between Airfield hangar and Northgate without changing the timing limits, equipment gates or economy.

- Remeasured the graded island, revised valley route and moving convoy. Distance accounts for $81,899 of $84,009 unaided. The last three sites take four modeled launches, including one miss.

- Rebalanced Sejjil and Sarmat for 22 missions without daily payouts or incoming waves.

- 2026-12-19 — Confirmed both timing estimates and documented the limits of range-based credit.

- Added per-objective attempt checks, rebalanced the five price bands and measured the shorter opening sequence.

- Account for the full 13-second finale and rerun both scenarios on the final terrain.

- Set 12 km timing targets and include the cost of the final purchase and full misses.

- Measured the 30-objective route with one level per open track for each upgrade video. Check distance share and readiness for the finale before its first launch.

- Count the new 11-second return flight in all four estimates, including the route with optional rewards.

- Timed the 41-mission layout at 40.32 and 31.22 minutes. Retiring the late duplicate relay brings the 40-mission route to 38.81 and 29.73 minutes under the same assumptions.
