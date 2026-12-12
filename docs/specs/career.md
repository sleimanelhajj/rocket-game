# Distance career

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Game composition](game-composition.md), [HUD](hud.md), [Screens](screens.md) |
| Owner files | `src/config/career.ts`, `src/game/career.ts`, `src/game/career.test.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts` |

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
4. Allow purchases only outside runs and with enough cash. Structure can be purchased once.
   Each other track has three levels. Deduct the current price and raise the track one level
   as a single update. Save successful purchases immediately.
5. The `missile-launcher:career:v1` key holds JSON containing cash, best and levels. Validate each field
   independently as a nonnegative safe integer, rejecting levels above three. Missing or invalid values
   default to zero. Ignore extra fields. Malformed JSON yields a fresh career.
   If browser storage fails, keep the career playable in memory and signal the limitation.
   Existing four-track saves retain their cash, best and levels, with Structure starting at zero.
   For both the saved profile and the optional reset backup, map previous numeric Structure
   levels 1, 2 and 3 to owned (1). Keep cash, best distance and other tracks unchanged.
   Missing, invalid and out-of-range Structure values become zero. Persist the canonical
   level on the next save.
6. Reset cash and upgrades only on explicit confirmation in this browser's Distance Run garage.
   Preserve the best distance, preferences and sandbox. Clear the last run counters and refresh
   the on-screen model. Allow undo before the next Play, even after a reload, by saving the
   previous balance and levels as one optional, validated `beforeReset` entry in the same save.
   Never reset automatically. Block repeated resets of empty progress and any reset outside
   the garage. Discard the undo on the next run. Keep the existing memory-only fallback.

## 3. Parameters
| Track | Level 1 | Level 2 | Level 3 | Unit |
|---|---|---|---|---|
| fuel | 100 | 1,200 | 6,600 | game currency |
| propulsion | 150 | 1,700 | 9,000 | game currency |
| controls | 200 | 1,500 | 8,000 | game currency |
| structure | 12,275 | — | — | game currency |
| income | 400 | 3,000 | 7,000 | game currency |

Income levels 0, 1, 2 and 3 award 1, 2, 3 and 5 currency units per new whole metre.
The Structure limit starts at 7 G. Its single purchase raises the limit to the arcade
meter's maximum of 9 G (`MAX_GAME_LOAD`). The same maximum applies across all builds.

The 13 upgrades cost $51,125 in total. The new Structure price combines the three former
prices. Other prices and the original per-metre rewards stay the same.

`upgradeProgress(profile)` counts all unowned levels as `remaining`. Count one `ready`
choice per track whose next level is affordable with the current balance. Return the
cheapest next track as `next`, breaking ties in shop order. Its `shortfall` is the extra
cash required, or zero if affordable. When all levels are owned, return null for `next`
and zero for every count. This calculation never spends cash or changes the profile.

### Pacing scenarios
Use the same scripted distances to compare purchasing strategies. These are economy
tests with fixed payouts per metre, independent of player performance. Runs 1–3 cover
75 m each, runs 4–8 cover 150 m, runs 9–15 cover 300 m, then each run covers 500 m.
After every run, buy repeatedly while the chosen next level is affordable. Carry leftover
cash forward. Only later runs benefit from a new income level.

| Purchasing strategy | First purchase | All 13 purchased |
|---|---|---|
| Buy the cheapest next level | Run 2 | Run 40 |
| Save for all three Income levels first, then buy the cheapest | Run 5 | Run 35 |

Another replay used the actual Island 01 course with default launch settings, no steering,
and the same game code for both price lists. With cheapest-first purchases, the first
purchase stayed at run 2 and completion moved from 16 to 64 runs. Saving exclusively
for Income first moved completion from 18 to 89 runs. These examples impose no run limits.

## 4. Interfaces
The garage uses `resetProgress()`, `canUndoReset` and `undoReset()` through the active session.
`createCareerStore()` returns read-only signals for `career`, `distance`, `earned` and `persistent`.
Use `begin()`, `advance(metres)`, `finish()` and `buy(track)` for changes. A purchase returns a success flag.
`nextCost(career, track)` returns null at maximum level. `rate(career)` returns the current per-metre income.
`structureLimit(level)` returns the game limit for that level and uses the default for an invalid level.

## 5. Rendering and assets
The HUD and menus read the signals. No assets required.

## 6. Out of scope
Cloud synchronization and multi-tab coordination.

## 7. Acceptance criteria
- [x] Reset and undo survive reload, respect the garage boundary and retain best distance.
- [x] Check both purchasing strategies, all prices and the $51,125 total.
- [x] Verify progress with insufficient funds, exact cash, multiple options, a partial shop and full ownership.
- [x] Runs of 30 m, 40 m and 30 m yield $100. Buying fuel leaves $0.
      Later runs of 90 m and 120 m yield $210. Buying controls leaves $10.
- [x] Pay once per whole metre, preserve personal best, and reset only current results.
- [x] Verify each price, income level, purchase guard and maximum level.
- [x] Reload after completion or purchase, recover malformed data and survive blocked storage.
- [x] Verify the single Structure price, limits, purchase guard, persistence, four-track
      compatibility and conversion of prior purchases in both the active profile and undo.

## Changelog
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
