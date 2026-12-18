# Island campaign timing

Status — implemented

Owner files — `src/config/career.ts`, `src/game/{campaign-pacing.test,campaign.test,career.test}.ts` and `src/ui/app-shell/app-shell.test.tsx`.

## Contract

Measure all 20 clears at 70% accuracy on reachable attempts. Target 30 minutes
without rewards and 20–25 with optional rewards, including 30 seconds per video.
Start fresh, use normal fuel and count full misses through landing, breach or
course exit. Require Sarmat, Fuel, Propulsion and Warhead 40 and a paid nuclear
upgrade before victory.

## Model and results

The test starts on January 2, 1970 for repeatable daily tasks. At 60 Hz it
flies the island from the default angle at full throttle. A reachable approach
passes the active objective’s range with its required upgrades. It uses the
moving scout distance and the 10.5 km victory marker. Miss approaches one,
four and seven in every ten. Short flights and breaches still cost time.
The timing model credits a hit at range and lets a miss fly to its end.
This estimates progression. Steering, last-second turns, precise contact and
extra browsing can change a player's time.

Allow 18 seconds for the intro, 11 for the flyover, four between attempts,
3.4 for ordinary impacts, one for victory and thirteen for the ending. Briefings
take three seconds for equipment, 4.5 for command sites or five for plot clips.
Advance defence in flight and between attempts. Pause it for reward playback.

Buy the cheapest level available, then each new vehicle. On Sarmat buy Fuel,
Propulsion and Warhead to 40 in that order, then pay $5,000 for the final
upgrade. The video route takes two permanent upgrade rewards with each of the
first four vehicles. These include the extra distance payout. The eight videos
take four minutes in total.

| Videos | Attempts | Vehicle purchase attempts | Breaches | Distance pay | Ordinary pay | Minutes |
|---:|---:|---|---:|---:|---:|---:|
| 0 | 72 | 27, 39, 51, 62 | 1 | $80,160 | $81,849 | 29.02 |
| 8 | 51 | 17, 24, 33, 40 | 0 | $72,743 | $74,532 | 24.54 |

At five-degree launch intervals the five capped vehicles reached 853, 2,743,
5,654, 8,709 and 12,000 m respectively. Sarmat's furthest powered sample
was 11,141 m. Every full-power arrival at the course limit included at
least half a second of unpowered flight. Throttle conservation extends
the burn within the powered reserve. Separate fixed-step tests fly the first three sites and confirm a finite-fuel win on the real course from the default pad.

## Reproduction

In PowerShell run the following from the repository root.

```powershell
$env:CAMPAIGN_REPORT = '1'
npm test -- src/game/campaign-pacing.test.ts --silent=false
```

## Changelog

- Account for the full 13-second finale and rerun both scenarios on the final terrain.

- Set 12 km timing targets and include the cost of the final purchase and full misses.

- Measured the 30-objective route with one level per open track for each upgrade video. Check distance share and readiness for the finale before its first launch.

- Count the new 11-second return flight in all four estimates, including the route with optional rewards.

- Timed the 41-mission layout at 40.32 and 31.22 minutes. Retiring the late duplicate relay brings the 40-mission route to 38.81 and 29.73 minutes under the same assumptions.
