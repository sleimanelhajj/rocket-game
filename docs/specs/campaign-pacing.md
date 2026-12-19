# Island campaign timing

Status — implemented · Stage 1

Owner files — `src/config/{career,progression,progression.test}.ts`, `src/game/{campaign-pacing.test,campaign.test,career.test}.ts` and `src/ui/app-shell/app-shell.test.tsx`.

## Contract

Measure all 20 clears at 70% accuracy on reachable attempts. Target 30 minutes
without rewards and 20–25 with optional rewards, including 30 seconds per video.
Start fresh, use normal fuel and count full misses through landing, breach or
course exit. Require Sarmat, Fuel, Propulsion and Warhead 40 and a paid nuclear
upgrade before victory.

Measure attempts per objective including misses. Shorten the wait for radar and move more of the total play time into the last seven objectives. Keep all vehicle caps mandatory and use whole-dollar prices. Increase early fuel gains while retaining the 4 and 10 second endpoints.

## Model and results

The test starts on January 2, 1970 for repeatable daily tasks. At 60 Hz it
flies the island from the default angle under automatic full power. A reachable approach
passes the active objective’s range with its required upgrades. It uses the
moving scout distance and the 10.5 km victory marker. Miss approaches one,
four and seven in every ten. Short flights and breaches still cost time.
The timing model credits a hit at range and lets a miss fly to its end.
These are modeled estimates. The test skips [direct hits and protected buildings](campaign-playability.md) and does not accumulate crater damage. Steering, retries and workshop time can change human completion times.

Allow 14 seconds for the intro, six for the flyover, four between attempts,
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
| 0 | 59 | 13, 23, 32, 50 | 1 | $105,443 | $107,132 | 30.24 |
| 8 | 41 | 8, 14, 20, 32 | 1 | $85,235 | $86,924 | 24.75 |

Attempts spent on each objective include the successful launch. Both routes use the same accuracy schedule as before.

| Videos | Balance | First four objectives | Objectives 5–13 | Last seven | Last seven total |
|---:|---|---|---|---|---:|
| 0 | Previous | 2, 6, 21, 5 | 3, 8, 1, 2, 1, 9, 1, 2, 1 | 1, 2, 1, 2, 1, 2, 1 | 10 |
| 0 | Current | 2, 4, 3, 6 | 6, 1, 6, 2, 1, 6, 1, 2, 1 | 2, 2, 1, 6, 1, 2, 4 | 18 |
| 8 | Previous | 2, 1, 16, 1 | 3, 4, 1, 3, 1, 5, 1, 2, 1 | 1, 2, 1, 2, 1, 2, 1 | 10 |
| 8 | Current | 2, 1, 3, 4 | 3, 1, 3, 2, 1, 3, 1, 2, 1 | 1, 2, 2, 2, 1, 2, 4 | 14 |

Increasing the workshop allowance to nine seconds also advances defence. This brings the two estimates to 34.75 and 28.54 minutes respectively.

At five-degree launch intervals the five capped vehicles reached 1,059, 2,814,
5,654, 8,709 and 12,000 m respectively. Sarmat's furthest powered sample
was 11,141 m. Every full-power arrival at the course limit included at
least half a second of unpowered flight. Separate fixed-step tests fly the first three sites and confirm a finite-fuel win on the real course from the default pad.

## Reproduction

In PowerShell run the following from the repository root.

```powershell
$env:CAMPAIGN_REPORT = '1'
npm test -- src/game/campaign-pacing.test.ts --silent=false
```

## Changelog

- 2026-12-19 — Confirmed both timing estimates and documented the limits of range-based credit.

- Added per-objective attempt checks, rebalanced the five price bands and measured the shorter opening sequence.

- Account for the full 13-second finale and rerun both scenarios on the final terrain.

- Set 12 km timing targets and include the cost of the final purchase and full misses.

- Measured the 30-objective route with one level per open track for each upgrade video. Check distance share and readiness for the finale before its first launch.

- Count the new 11-second return flight in all four estimates, including the route with optional rewards.

- Timed the 41-mission layout at 40.32 and 31.22 minutes. Retiring the late duplicate relay brings the 40-mission route to 38.81 and 29.73 minutes under the same assumptions.
