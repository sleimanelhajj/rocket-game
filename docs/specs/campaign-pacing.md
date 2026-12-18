# Island campaign timing

Status — implemented

Owner files — `src/config/career.ts`, `src/game/{campaign-pacing.test,campaign.test,career.test}.ts` and `src/ui/app-shell/app-shell.test.tsx`.

## Contract

Measure from a fresh career through the final first clear, in course order, across all 30 objectives.
Aim for 40 minutes without optional rewards and 30 minutes with successful optional rewards.
Include 30 seconds per reward video and four seconds between launches for results, shopping and retry.
Count the full 18-second intro, [11-second flyover](opening-route.md), 3.4 seconds of impact after ordinary attempts and 0.9 seconds on victory, and one briefing per clear.
Allow five seconds for plot clips, 4.5 for command sites and three for equipment and nine seconds for the ending.
Freeze defence during playback. Include normal fuel, daily awards on a fixed day, real vehicle
gates and prices, and no practice, reset or network delays. Both paths must buy all four vehicles.
Check that the final approach has Sarmat with Warhead 40 and that at least 90% of ordinary earnings come from distance. Preserve saved purchases and balances.

## Verification

Replay the island at 60 Hz with the same controls and scripted hit schedule in both paths.
Log attempts, claims, vehicle entry, breaches and elapsed time. Check each budget within two minutes.
Treat the estimates as a regression model. Marker contact and real player accuracy need separate checks.

## Model

- Start on January 2, 1970 local time for repeatable daily tasks. Use the island heightmap,
  default angle and full throttle. End each attempt at crash, breach or nominal objective range.
  Update scout range as it approaches. Use the final mission’s 17 km zone in place of the fortress range. Bank the actual distance and any incidental interception bonus. Defence advances in flight and
  between attempts. Workshop arrivals are safe.
- Use the same practiced-player assumption on both routes. Miss the first reachable approach
  of each five, then clear the next four. Short flights and breaches cost time without using
  up an accuracy slot. For sensitivity, replay at 60% with hits on approaches two, four and five.
- Buy the cheapest level first, then the next vehicle as soon as the shop permits it.
  In the optional route, take permanent upgrades on the first two eligible attempts with each of the first four vehicles.
  Stop after eight successful claims. Use the production grant logic and unchanged vehicle caps.
  The playback charge adds four minutes to this route. No external provider runs in the test.
- Stop after the ending film, before any further shopping. This estimates an experienced player's
  time to finish the course. Steering, actual contact, time spent past a missed objective,
  extra browsing and network waits can change that time. Separate tests check the opening flights, all active contact volumes and the removal of an intervening block.

## Measurements

Vehicle entries list the attempt after which each purchase was made, in fleet order.
The 40 and 30 minute goals apply to practiced play. The 60% replay checks upper limits of
55 and 42 minutes respectively.

| Reachable accuracy | Claims | Attempts | Vehicle entries | Breaches | Minutes |
|---|---:|---:|---|---:|---:|
| 80% | 0 | 73 | 22, 36, 56, 69 | 1 | 39.78 |
| 80% | 8 | 52 | 14, 23, 37, 46 | 1 | 31.42 |
| 60% | 0 | 80 | 22, 37, 58, 72 | 2 | 41.76 |
| 60% | 8 | 62 | 14, 24, 41, 51 | 1 | 34.03 |

Distance paid $123,157 of $126,056 in ordinary earnings on the practiced route without videos
and $107,137 of $109,861 on the equivalent route with videos. Both had Sarmat and Warhead 40
before the first attempt at the final mission.

## Reproduction

In PowerShell run the following from the repository root.

```powershell
$env:CAMPAIGN_REPORT = '1'
npm test -- src/game/campaign-pacing.test.ts --silent=false
```

## Changelog

- Measured the 30-objective route with one level per open track for each upgrade video. Check distance share and readiness for the finale before its first launch.

- Count the new 11-second return flight in all four estimates, including the route with optional rewards.

- Timed the 41-mission layout at 40.32 and 31.22 minutes. Retiring the late duplicate relay brings the 40-mission route to 38.81 and 29.73 minutes under the same assumptions.
