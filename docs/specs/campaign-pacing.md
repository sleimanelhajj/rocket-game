# Island campaign timing

Status — implemented · Stage 1

Owner files — `src/config/{career,progression,progression.test}.ts`, `src/game/{campaign-pacing.test,campaign.test,career.test}.ts` and `src/ui/app-shell/app-shell.test.tsx`.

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

## Reproduction

In PowerShell run the following from the repository root.

```powershell
$env:CAMPAIGN_REPORT = '1'
npm test -- src/game/campaign-pacing.test.ts --reporter=verbose
```

## Changelog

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
