# Distance career

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Game composition](game-composition.md), [HUD](hud.md), [Screens](screens.md) |
| Owner files | `src/config/career.ts`, `src/config/target-course.ts`, `src/game/distance-goals.test.tsx`, `src/config/progression.ts`, `src/config/daily-challenges.ts`, `src/game/daily-challenges.ts`, `src/game/daily-challenges.test.ts`, `src/game/career.ts`, `src/game/career.test.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/ui/app-shell/types.ts`, `src/ui/course-view.fixture.ts`, `src/ui/screens/garage.tsx`, `src/ui/screens/garage.css`, `src/ui/app-shell/app-shell.test.tsx`, `src/game/mode-navigation.test.tsx` |

## 1. Purpose
Award game currency for exploring farther from the starting point. Let players spend the balance on upgrades between runs and keep progress in this browser.

## 2. Behaviour
1. A fresh career starts with zero cash, zero best distance and level zero in all five tracks.
2. Begin clears the current distance and earnings. Advance accepts displacement in metres, rounds down,
   and awards only the difference above this run's previous maximum. Backtracking and repeated reports
   pay nothing. Ignore nonfinite, negative or unsafe values. Update distance, earnings, cash and personal best together.
3. Finishing closes a run exactly once, preserves results and writes the career to local storage.
   Composition calls finish on normal completion, before retry or quit, and on pagehide.
   Starting again clears the current results and keeps all career values.
4. Allow purchases only outside runs and with enough cash. Structure has two ordered purchases.
   Each other track has forty levels. Deduct the current price and raise the track one level
   as a single update. Save successful purchases immediately.
5. Keep the `missile-launcher:career:v1` key. Save a top-level `version: 2` alongside cash,
   best and levels. Validate each field independently as a nonnegative safe integer within
   the track cap for that version. Missing or invalid values default to zero. Ignore extra
   fields. Malformed JSON yields a fresh career.
   If browser storage fails, keep the career playable in memory and signal the limitation.
   Unversioned and v1 saves use the conversion table below for the profile and its optional
   undo backup. Preserve cash, best, previously unlocked parts and completed tracks. An
   existing Structure purchase includes both new benefits. A missing track starts at zero.
   Write the converted records only on the next normal save. Never migrate a v2 level twice.
6. On explicit garage confirmation, reset cash, upgrades and all completed targets together.
   Keep the best distance, daily progress, preferences and sandbox. Clear the last run counters,
   reopen the course at the tank and refresh the preview. Treat saved target clears alone as
   progress. Save the previous balance, levels and validated target IDs in `beforeReset` so
   undo restores all three together even after a reload. Older backups without target IDs
   inherit the IDs the previous reset kept on the active profile.
   Never reset automatically. Block repeated resets of empty progress and any reset outside
   the garage. Discard the undo on the next paid run. Keep the existing memory-only fallback.

### 2.1 Optional practice runs

Two independent switches in the Distance Run garage and results control the next run.
**Test upgrades** starts with a temporary copy of the purchased levels. Players can raise
or lower each track independently from zero through its cap, including levels below their
own purchases. Use the price table length for each track. Edits in the garage update the
preview immediately. Changes on the results screen apply on Retry and leave the completed
flight intact. Turning off Test upgrades discards the copy and restores purchased levels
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

A completed career attempt can earn a course target reward and [daily challenge
rewards](daily-challenges.md). Add both in whole dollars on top of normal distance
earnings. The Income track applies only to distance. Save cash and challenge progress
together in the existing v2 record. The optional `daily` entry is independent of the
reset backup. Reset and undo must never replay earned daily bonuses.

Use `finish({ targetId })` only after a completed flight. Omit the ID on a miss.
The ordinary `finish()` still banks partial distance on exit. Look up the reward in
the [course](target-course.md) table. Only an uncleared, known ID may earn it.
The ten first-clear awards range from $180 to $90,000 and total $298,380. This revision halves awards 5–10 only.
Store final amounts in the course table so
the picker, HUD, results and wallet agree. Keep distance income, daily rewards
and upgrade prices unchanged. Existing saves receive the new amounts only for
targets still open.
Persist optional `completedIds` alongside cash in v2. Ignore unknown, duplicate
or malformed IDs. Each target pays once per career, including a new career after reset.
Keep the total in `earned` and publish the two components as `targetBonus` and
`dailyBonus` for the result breakdown. Clear them on the next paid run and reset.
Ignore invalid or unsafe target values and never exceed safe integer currency.
Practice keeps every payout and saved counter unchanged.

## 3. Parameters
| Track | First price | Cap | Old levels 0, 1, 2, 3 become |
|---|---:|---:|---|
| Fuel | $10 | 40 | 0, 13, 27, 40 |
| Propulsion | $15 | 40 | 0, 13, 27, 40 |
| Controls | $20 | 40 | 0, 1, 14, 40 |
| Structure | $600 | 2 | 0, 2, 2, 2 |
| Income | $25 | 40 | 0, 10, 20, 40 |

For each forty-level track the next price is the first price times 1.21 to the power
of the current level, rounded once to the nearest dollar. The two Structure purchases are
the Mach 1 shield at $600, then a 7 G to 9 G limit increase at $25,000. Only the second
raises the arcade limit. All 162 purchases cost $708,064 combined.

Each whole metre pays 10 cents plus 1 cent per Income level, up to 50 cents. Round down
once on the running total for this attempt. Compute in integer cents before conversion to
whole dollars, so incremental reporting and large jumps yield the same wallet balance.
Remainders carry through the run and expire at the end. Track distance and best even if
the payout remains zero.

`upgradeProgress(profile)` counts all unowned levels as `remaining`. Count one `ready`
choice per track whose next level is affordable with the current balance. Return the
cheapest next track as `next`, breaking ties in shop order. Its `shortfall` is the extra
cash required, or zero if affordable. When all levels are owned, return null for `next`
and zero for every count. This calculation never spends cash or changes the profile.

### Pacing scenarios
Compare both strategies on a deterministic series of distances, excluding bonuses and independent of flight
performance. For run n starting at 1, use 75 m × 1.05^(n − 1), rounded to the nearest
metre and capped at 40,000 m. This regression fixture does not predict a player's range.
After every run, buy repeatedly while the chosen next level is affordable. Carry leftover
cash forward. Only later runs benefit from a new income level.

| Purchasing strategy | First purchase | All 162 purchased |
|---|---|---|
| Buy the cheapest next level | Run 2 | Run 151 |
| Save for all Income levels first, then buy the cheapest | Run 4 | Run 147 |

### Island 01 playthroughs

On 2026-12-12, a second check used the actual 20× Island 01, ArcRun at 60 Hz and an
in-memory career store. Start fresh, launch at the same setting each time, leave the
controls untouched and repeatedly buy the cheapest available level after each result.
The elapsed estimate includes 2.5 seconds of impact playback per run and excludes menus.

| Series | First purchase | First fins | Mach shield | Wing | All purchases | Runs without purchases | Elapsed |
|---|---:|---:|---:|---:|---:|---:|---:|
| Default start | 2 | 12 | 77 | 133 | 183 | 36 | 69 min 55 s |
| Alternate fixed start | 1 | 5 | 35 | 58 | 107 | 6 | 80 min 43 s |

Neither series had consecutive empty results. These deterministic examples measure pacing.
They cannot establish how much people enjoy repeating runs. See the
[playtest proposals](../research/distance-run-engagement.md) for the design implications.

## 4. Interfaces
The session exposes `testUpgrades`, `setTestUpgrades(enabled)` and
`setPracticeLevel(track, level)`. Accept edits only while Test upgrades is on in
the Distance Run garage or results. Reject invalid tracks and fractional, nonfinite
or out-of-range levels. Return false for rejected changes and preserve the preview.
Keep each run's levels immutable and reuse the current selection across retries.

The garage uses `canReset`, `resetProgress()`, `canUndoReset` and `undoReset()` through the active session.
`createCareerStore()` returns read-only signals for `career`, `distance`, `earned`, `persistent`,
`targetBonus`, `dailyBonus` and `daily`. Use `begin()`, `advance(metres)`, `finish()`,
`finish({ targetId })`, `refreshDaily()` and `buy(track)` for changes. A purchase returns a success flag.
`nextCost(career, track)` returns null at maximum level. `rate(career)` returns the current per-metre income.
`payout(metres, career)` returns whole dollars for the run. `structureLimit(level)` returns
the game limit for that level and uses the default for an invalid level. `hasMachShield(level)`
returns true at Structure levels 1 and 2.

## 5. Rendering and assets
The HUD and menus read the signals. No assets required.

## 6. Out of scope
Cloud synchronization and multi-tab coordination.

## 7. Acceptance criteria
- [x] Verify all ten first-clear bonuses and the total separately from daily and distance earnings.
- [x] Set each track independently in either direction, reject invalid edits, preserve the completed flight and restore purchased levels.
- [x] Combine distance, target and daily rewards once per completed career flight.
- [x] Verify each practice option separately and combined, including the preview, reset backup, storage isolation, restart, results, exit and return to paid flight.
- [x] Reset and undo survive reload, respect the garage boundary and retain best distance.
- [x] Check both purchasing strategies, all prices and the combined total.
- [x] Verify progress with insufficient funds, exact cash, multiple options, a partial shop and full ownership.
- [x] Runs of 30 m, 40 m and 30 m yield $10. Buying fuel leaves $0.
      Later runs of 90 m and 120 m yield $21. Buying controls leaves $1.
- [x] Pay the same for a single distance report and many small reports. Preserve personal best.
- [x] Verify each price, income level, purchase guard and maximum level.
- [x] Reload after completion or purchase, recover malformed data and survive blocked storage.
- [x] Verify both Structure prices, limits, purchase guards, persistence, four-track
      compatibility and conversion of prior purchases in both the active profile and undo.

## Changelog

- 2026-12-14 · See [Highland Drive and sky rings](highland-drive.md) for the driving mode, optional arcade objectives and graphics updates.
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
