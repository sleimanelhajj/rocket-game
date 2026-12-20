# Distance career

| Field | Value |
|---|---|
| Status | implemented |
| Save migration owners | `src/game/campaign-save.ts`, `src/game/campaign-save.test.ts`, `src/game/map-migration.test.ts` |
| Stage | 1 |
| Depends on | [Game composition](game-composition.md), [HUD](hud.md), [Screens](screens.md) |
| Owner files | `vite.config.ts`, `src/game/release-key.ts`, `src/game/release-key.test.ts`, `src/config/career.ts`, `src/config/target-course.ts`, `src/game/distance-goals.test.tsx`, `src/config/progression.ts`, `src/game/career.ts`, `src/game/campaign-save.ts`, `src/game/campaign.test.ts`, `src/game/campaign-pacing.test.ts`, `src/game/career.test.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/ui/app-shell/types.ts`, `src/ui/course-view.fixture.ts`, `src/ui/screens/garage.tsx`, `src/ui/screens/garage.css`, `src/ui/app-shell/app-shell.test.tsx`, `src/game/mode-navigation.test.tsx` |

## 1. Purpose
Award game currency for exploring farther from the starting point. Let players spend the balance on upgrades between runs and keep progress in this browser.

## 2. Behaviour
1. A fresh career starts with zero cash, zero best distance and level zero in all seven tracks on the starter vehicle.
2. Begin clears the current distance and earnings. Advance accepts displacement in metres, rounds down,
   and awards only the difference above this run's previous maximum. Backtracking and repeated reports
   pay nothing. Ignore nonfinite, negative or unsafe values. Update distance, earnings, cash and personal best together.
3. Finishing closes a run exactly once, preserves results and writes the career locally in Basic and standalone builds. Full writes to the active SDK slot, with memory-only play when unavailable.
   Composition calls finish on normal completion, before retry or quit, and on pagehide.
   Starting again clears the current results and keeps all career values.
4. Allow purchases only outside runs and with enough cash. Use the vehicle caps below.
   Deduct the price and apply one level atomically. Only allow the next vehicle purchase
   after every current cap is met. Keep all levels permanently and immediately save.
5. Use `missile-launcher:career:v1` in development and tests. [Portal](portal.md) builds append a stable `:crazygames` suffix. Standalone production builds append the deployed commit SHA to that key. Use a fresh ID once per build if no commit metadata is available. Read only the current release, including best, damage, clears, purchases and reset backups. Preserve settings and same-release progress across reloads. Write version 4 on the next normal save.
   Store cash, best, vehicle index, levels, validated completedIds
   and optional beforeReset. Use nonnegative safe integers within each field's global cap,
   defaulting to zero for missing or invalid values. Corrupt JSON starts fresh. Preserve
   memory-only play and report unavailable storage. Apply the old conversion table only
   to unversioned and v1 levels. Migrate v2 levels without conversion. Pre-v3 saves keep
   every purchased level even above the current cap, start at vehicle zero and retain
   original clears 1–10. Preserve v3 vehicles, balances, other levels and all valid clears.
   Multiply each valid v3 impact level (0–5) by eight exactly once. Apply the same migration to undo records.
   Record optional [building damage](building-damage.md) with each v4 wallet and its undo snapshot.
   Drone Campaign unlocks with Sandbox after Voss (ID 30). A [private playtest link](campaign-chooser.md) permits only drone access before victory. Keep the optional `desert` profile in the same v4 wallet
   and reset backup. Reset clears both chapters. Undo restores both across reloads.
6. On explicit garage or results confirmation, reset vehicle, cash, upgrades, tree strikes, building damage and all completed targets together.
   Keep the best distance and preferences. Clear the last run counters,
   reopen the course at the scout and refresh the preview. Treat saved target clears alone as
   progress. Save the previous vehicle, balance, levels, map damage and validated target IDs in `beforeReset` so
   undo restores the complete map and balance even after a reload. Older backups without target IDs
   inherit the IDs the previous reset kept on the active profile.
   Within a release, never reset automatically. Block repeated resets of empty progress and any reset outside
   the garage or results workshop. Reset trees, buildings and the entire fleet back to the 122mm. Discard the undo on the next paid run. Keep the existing memory-only fallback.

### 2.1 Optional practice runs

In standalone builds only, two independent switches in the Distance Run garage and results control the next run.
**Test upgrades & rockets** starts with a temporary copy of the owned rocket and purchased levels. Select any of the five rockets, including locked ones, without changing test levels. Players can raise
or lower each track independently from zero through its cap, including levels below their
own purchases. Use the price table length for each track. Edits in the garage update the
preview immediately. Changes on the results screen apply on Retry and leave the completed
flight intact. Turning off Test upgrades & rockets discards the copy and restores the owned rocket and levels
even when Unlimited fuel stays on. Leave practice active when the test levels happen to
match the purchased ones while the switch is on.
**Unlimited fuel** keeps the gauge full without changing owned levels or throttle controls.
Both default off, survive retries and clear on leaving Distance Run or reloading.
While either is enabled, show the effective levels but never write them to the wallet.
Do not allow purchases, resets or undo while a practice option is enabled.

Capture practice status when starting an attempt. Track its greatest whole-metre distance
in memory and pay zero. Never open the career wallet for practice, change the player's best,
consume a pending reset backup or save practice data on any exit. Practice status and distance
for a completed run remain fixed when the player changes the next run's options. Switching
both off restores the actual profile and normal purchases immediately. The next career
launch records earnings as usual.

### 2.2 Completion bonuses

During an open career flight, each ring pass adds exactly $10 to cash, earnings and the run's ring total. Further distance reports preserve ring cash. Income upgrades and both video rewards apply only to distance pay. Ignore ring calls outside a run. Clear the ring total on begin and reset. Practice and preview leave the wallet untouched.

Use `finish({ targetId })` for an optional first-clear bonus on top of distance and ring earnings. Ignore duplicate, unknown or locked IDs. Combine all amounts once and save the damage, contact history and wallet together. Plain `finish()` banks distance and collected rings. No daily or raid awards. Map revision 5 translates the earlier barracks and nearby strikes on load for both the main and reset saves.
Map revision 6 inserts the maintenance hangar (ID 44) between the original
hangar (7) and Northgate (24). For version 3 and 4 careers from earlier maps,
credit 44 if both 7 and 24 are cleared or the player already finished the
campaign (30). Preserve all other valid IDs and sandbox access. A player who
cleared only the first hangar can still play the new mission and earn its
first-clear reward. Never change cash, upgrades, best, damage or strike
coordinates for this insertion. Apply the same rule to reset backups.
Write revision 6 on the next normal save. Practice clears remain separate.

Completion after one or more purchases reports the signed whole-metre difference
from the previous completed paid attempt this session. Never compare against practice.
Clear run-specific signals on next launch or reset.

### 2.3 Optional reward

Allow one grant after a completed career flight. On confirmed success only, pay 2.5 times the
distance component (round down the bonus), or permanently raise every available track by one level without spending cash.
Include one additional copy of that flight's distance pay with an upgrade grant.
Keep imported levels above the current caps. Hide the upgrade reward if all tracks are at cap. Never bypass a vehicle cap. Add cash grants to
`earned` and report separately as `rewardBonus`. A rejected grant changes nothing.
Starting another career attempt, reset, reload or a successful grant ends eligibility.
Practice and abandoned runs never qualify. No reward is necessary for progression.

## 3. Parameters

Set prices per vehicle so even flights that miss their target fund upgrades. Distance should supply at least 90% of non-video earnings over the course. Allow a practiced player to buy Sarmat and reach Warhead 40 before clearing the final objective.
| Track | First price | Cap | Old levels 0, 1, 2, 3 become |
|---|---:|---:|---|
| Fuel | $10 | 40 | 0, 13, 27, 40 |
| Propulsion | $11 | 40 | 0, 13, 27, 40 |
| Controls | $14 | 40 | 0, 1, 14, 40 |
| Structure | $600 | 2 | 0, 2, 2, 2 |
| Income | $12 | 40 | 0, 10, 20, 40 |
| Warhead | $15 | 40 | 0 |
| Radius | $15 | 40 | 0 |

| Vehicle index | Label | Entry cost | Fuel, Propulsion, Controls, Income cap | Structure cap | Warhead and Radius cap |
|---:|---|---:|---:|---:|---:|
| 0 | 122mm | Free | 8 | 0 | 8 |
| 1 | Tomahawk | $100 | 16 | 0 | 16 |
| 2 | Khorramshahr | $500 | 24 | 1 | 24 |
| 3 | Sejjil | $3,000 | 32 | 1 | 32 |
| 4 | Sarmat | $6,500 | 40 | 2 | 40 |

Each vehicle adds eight levels to both impact tracks. Split each track's tier budget
($120, $360, $800, $6,400, $8,000) evenly into whole dollars, adding one dollar to
the last purchases for any remainder. Warhead adds 0.025× per level from 1× to 2×.
Except for the [scout](scout.md), Radius starts at direct contact only and interpolates linearly between 0, 12, 30,
65, 125 and 240 game metres at levels 0, 8, 16, 24, 32 and 40.

Keep Fuel, Propulsion, Controls and Income at their listed first prices for all eight starter levels.
For later tiers use bases of $10, $15, $20 and $25 respectively, multiplied by 3, 6, 16 and 40 in successive bands of eight levels. Within each later band, multiply by 1.05 for each level
already owned in that band. Round once to the nearest dollar. The two Structure purchases are
the Mach 1 shield at $600, then a 7 G to 9 G limit increase at $3,000. Only the second
raises the arcade limit. The 242 levels cost $78,784 combined, plus $10,100 for four vehicles. The optional $5,000 Nuclear upgrade is permanent in this career. It requires Warhead 40 on Sarmat and triples the equipped radius. See [Last Stand](last-stand.md) for the victory requirements.

Each whole metre pays 10 cents plus 1 cent per Income level, up to 50 cents. Round down
once on the running total for this attempt. Compute in integer cents before conversion to
whole dollars, so incremental reporting and large jumps yield the same wallet balance.
Remainders carry through the run and expire at the end. Track distance and best even if
the payout remains zero.

`upgradeProgress(profile)` counts unowned levels up to the current caps as `remaining`. Count one `ready`
choice per track whose next level is affordable with the current balance. Return the
cheapest next track as `next`, breaking ties in shop order. Its `shortfall` is the extra
cash required, or zero if affordable. When all levels are owned, return null for `next`
and zero for every count. This calculation never spends cash or changes the profile.

### Pacing scenario

See [Island campaign timing](campaign-pacing.md) for the full 23-objective simulation,
including playback, shop time, the two Voss calls and accuracy assumptions.

## 4. Interfaces
The session exposes `testUpgrades`, `setTestUpgrades(enabled)`, `setPracticeVehicle(index)` and
`setPracticeLevel(track, level)`. Accept edits only while Test upgrades & rockets is on in
the Distance Run garage or results. Reject invalid or noninteger vehicle indices, invalid tracks and fractional, nonfinite
or out-of-range levels. Return false for rejected changes and preserve the preview.
Keep each run's levels immutable and reuse the current selection across retries.

The garage uses `canReset`, `resetProgress()`, `canUndoReset` and `undoReset()` through the active session.
`createCareerStore()` returns read-only signals for `career`, `distance`, `earned`, `persistent`,
`targetBonus`, `ringBonus` and `completedIds`. Use `begin()`, `advance(metres)`, `collectRing()`, `finish()`,
`finish({ targetId })`, and `buy(track)` for changes. A purchase returns a success flag.
`buyVehicle()` spends the next entry price. `grantReward(kind, track?)` returns success.
The wallet exposes `rewardAvailable`, `rewardBonus`, `distanceDelta`.
`nextCost(career, track)` returns null at or beyond the current cap. `rate(career)` returns the current per-metre income.
`payout(metres, career)` returns whole dollars for the run. `structureLimit(level)` returns
the game limit for that level and uses the default for an invalid level. `hasMachShield(level)`
returns true at Structure levels 1 and 2.

## 5. Rendering and assets
The HUD and menus read the signals. No assets required.

## 6. Out of scope
Multi-tab merging. Reject conflicting Full writes and preserve the existing SDK slot. See [Portal](portal.md) for migration, backups and sign-in behavior.

## 7. Acceptance criteria
- [x] Bank $10 per ring in career play. Keep ring earnings fixed across distance updates, Income upgrades and video rewards. Persist cash on finish and clear the displayed total on retry or reset.
- [x] Start fresh on a new release and preserve the active save on reload.
- [x] Verify all 23 first-clear bonuses separately from distance earnings.
- [x] Exercise each vehicle gate and reset/undo with permanent upgrades.
- [x] Reject invalid claims, double claims, over-cap grants and claims during a flight.
- [x] Set each track independently in either direction, reject invalid edits, preserve the completed flight and restore purchased levels.
- [x] Combine distance and first-clear rewards once per completed career flight.
- [x] Verify each practice option separately and combined, including the preview, reset backup, storage isolation, restart, results, exit and return to paid flight.
- [x] Reset and undo survive reload, respect the garage boundary and retain best distance.
- [x] Check both pacing scenarios, all prices and the combined total.
- [x] Verify progress with insufficient funds, exact cash, multiple options, a partial shop and full ownership.
- [x] Runs of 30 m, 40 m and 30 m yield $10. Buying fuel leaves $0.
      Later runs of 90 m and 120 m yield $21. Buying controls leaves $7.
- [x] Pay the same for a single distance report and many small reports. Preserve personal best.
- [x] Verify each price, income level, purchase guard and maximum level.
- [x] Reload after completion or purchase, recover malformed data and survive blocked storage.
- [x] Verify both Structure prices, limits, purchase guards, persistence, four-track
      compatibility and conversion of prior purchases in both the active profile and undo.

## Drone Campaign economy

- Chapter 2 uses the same store, seven tracks, prices, run rewards, mission order and damage rules as Chapter 1.
  Start on the FPV quad, then offer Shahed-136, MQ-9 Reaper, Kızılelma, X-47B and S-70 Okhotnik.
  Split the final upgrade band across the last two aircraft. Only the S-70 can equip Nuclear.
- Expose the active fleet through `drone` and Chapter 2's clear count through `droneCompleted`.
  Reject `switchChapter(true)` until Chapter 1 clears Voss. Reject switches during a paid run.
  Switching clears results, reward eligibility and previous-flight comparisons. Reload opens Chapter 1.
- Store a second full career with `drone: true` under `desert` in the same v4 save. Preserve independent best distances,
  balances, levels, tree strikes, damage and clears. Reset both together and return to Chapter 1.
  Keep both best distances. Undo restores both profiles, including after reload.
- Import demo cash, the highest drone justified by consecutive demo wins and corresponding paid upgrades.
  Demo mission and prop IDs do not identify island targets or buildings. Start the shared course at the scout.

## Changelog

- Support drone-only saves, reset and undo before Voss for authorized standalone playtests.

- Replaced the separate demo wallet with a second profile in the shared career store.

- 2026-12-19 — Added revision 6 hangar credit to existing careers and reset backups.
  Verified the mission boundary, first-clear pay, completed careers, unchanged map damage and reload.

- 2026-12-19 — Added fixed $10 ring passes to career earnings. Covered both video grants, partial saves, reset and undo, and the safe balance limit.

- Full now reads and writes career progress through the SDK. Basic and standalone retain their local stores.

- Repriced Sejjil and Sarmat, removed daily and wave pay and kept Warhead 40 independent of other tracks.

- 2026-12-18 — Kept portal progress across Basic and Full uploads using the shared portal namespace.

- Reduced starter prices and moved more spending to the last two vehicles. The full garage costs $145,234 before the separate $5,000 finale purchase.

- Repriced the five upgrade bands for a 12 km course. A full garage costs $77,961 before the separate $5,000 finale purchase.

- Rebalanced all five vehicle bands around distance income. The 30 first clears add $2,710 combined. A confirmed upgrade video now grants one level per open track plus one copy of distance earnings.

- 2026-12-18 — Scoped production saves to each deployed commit and verified same-release reload, undo and daily isolation.

- Repriced the first two vehicles and four growth tracks for the compact course. Kept first upgrade prices, income rates and the 40 remaining awards totaling $1,109,820. Ignore retired relay 29 when loading earlier profiles.

- 2026-12-18 — Added building damage to the stored profile, reset and undo. Practice keeps its own temporary map.
- 2026-12-18 — Added temporary rocket selection across all five models. Session tests cover launch, retry, invalid indices, storage isolation and restoration on exit.

- 2026-12-18 — Split each Warhead and Radius purchase into eight steps and migrate v3 wallets and undo records.

- 2026-12-18 — Measured 30 and 35 objectives with parked trucks, occasional raiders and safe workshop movement.

- 2026-12-18 — Retained the 30-objective benchmarks and measured the five extra city flights separately. Preserved all earlier prices and rewards.

- 2026-12-18 — Retune distance-only awards to 2.5× after testing the rhythm of vehicle unlocks.

- 2026-12-18 — Triple distance-only claims so they pay more cash than upgrade claims.

- 2026-12-18 — Verified the v3 wallet, shop, portal handoff and Island 01 pacing controls.

- 2026-12-18 — Specified four permanent levels on all open tracks, with hard vehicle caps.

- 2026-12-18 — Specify a capped three-level upgrade reward with doubled distance pay.

- 2026-12-18 — Added an independent island earning-speed control.

- 2026-12-18 — Forward successful local saves to the portal adapter.

- 2026-12-18 — Specified five cumulative vehicle tiers, two impact tracks, wave pay, optional rewards and the v3 save.

- 2026-12-13 — Halved awards 5–10. Kept awards 1–4, all upgrade costs, daily challenges, income and existing balances intact.
- 2026-12-13 — Reset and undo now include validated course progress. Verified older saves,
  target-only progress, reload, first-clear awards and protection against repeated daily pay.
- 2026-12-13 — Halved bonuses for targets 6–10, bringing the course total to $578,130.
- 2026-12-13 — Tripled all ten course payouts. Checked the picker and results,
  the $1,101,630 course total, daily bonuses, practice and repeat clears.
  All 31 career and distance goals tests passed.
- 2026-12-13 — Specified triple first-clear awards without changing other earnings or prior clears.
- 2026-12-13 — Saved validated clears and the matching award together. Tested reload,
  repeat contacts, switching practice, reset, undo and the last remaining goal.
- 2026-12-13 — Specified persistent course clears with one canonical reward per ID.
- 2026-12-13 — Implemented separate test levels, validated each track against the shop cap
  and checked retries, results, purchased levels and save isolation. All 44 session,
  daily challenge and career tests passed.
- 2026-12-13 — Specified independent practice levels for the five upgrade tracks.
- 2026-12-13 — Implemented automatic settlement of target and daily bonuses. Rechecked
  repeated completion, reload, exit, reset, clock changes and distance-only purchase pacing.
- 2026-12-13 — Specified completion and daily bonuses, preserving the 162 upgrade prices.
- 2026-12-13 — Verified temporary upgrades and fuel, saved progress and reset undo, and the return to paid runs after practice.
- 2026-12-12 — Specified optional, unsaved practice using temporary equipment and unlimited fuel.
- 2026-12-12 — Replayed both Island 01 series after the change to long descents. Prices and saves are unchanged.
- 2026-12-12 — Checked the full 162-purchase curve with the real map and recorded two playthroughs.
- 2026-12-12 — Implemented the 162-purchase shop, cumulative rewards and migration in
  `src/config/career.ts` and `src/game/career.ts`. All 17 career tests passed including
  both scripted spending strategies, reload, undo, blocked writes and price caps.
- 2026-12-12 — Specified 40-level tracks, two Structure upgrades, cent rates and save migration.
- 2026-12-12 — Replayed both Island 01 purchasing strategies with the single Structure price.
- 2026-12-12 — Implemented the one-time $12,275 Structure upgrade in `src/config/career.ts`
  and migrated active and backup profiles in `src/game/career.ts`. All 15 tests in
  `src/game/career.test.ts` passed. The scripted strategies now take 40 and 35 runs.
- 2026-12-12 — Specified a single Structure purchase and compatibility with existing saves.
- 2026-12-12 — Added a reversible garage reset. Checked reload and compared price lists on Island 01.
- 2026-12-12 — Repriced the 15 levels in `src/config/career.ts` and added `upgradeProgress`.
  Verified both scripted strategies in `src/game/career.test.ts`. Cheapest first took 41 runs,
  up from 16. Prioritising Income took 35 runs, up from 12.
- 2026-12-12 — specified Structure as the fifth upgrade track, displayed before Income.
- 2026-12-12 — specified per-run distance earnings, purchase rules and local save format.
- 2026-12-12 — implemented local career storage and upgrade transactions. Five tests include the $100 and $210 examples.
- 2026-12-12 — implemented Structure purchases and the arcade limit lookup. Seven career tests pass, including four-track save migration.

- 2026-12-18 — Reset and undo now include saved tree impacts. Confirming a reset on the results screen opens the starter garage. Practice keeps a separate history.

### First mission and returning players — implemented

Owner files include `src/config/target-course.ts`, `src/game/{career,arc-session}.ts` and `src/ui/screens/garage.tsx`. A saved tank clear passes the new first mission without additional reward. Fresh starts and confirmed resets open on the scout. Preserve undo and the saved cash balance.

- 2026-12-18 — Verified a fresh $100 first result including the $90 scout award.
