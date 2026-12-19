# Distance Run daily challenges

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Career](career.md), [Screens](screens.md), [HUD](hud.md) |
| Owner files | `src/config/daily-challenges.ts`, `src/game/daily-challenges.ts`, `src/game/daily-challenges.test.ts`, `src/game/career.ts`, `src/game/career.test.ts`, `src/ui/screens/daily-challenges.tsx`, `src/ui/screens/daily-challenges.css`, `src/ui/screens/daily-challenges.test.tsx` |

## 1. Purpose

Offer three daily goals with automatic cash rewards. New players can progress on short runs
and advanced players receive goals worth pursuing with their existing upgrades.

## 2. Behaviour

The [daily flight](play-modes.md) appears above the three goals. Its loaner and best score rotate at UTC midnight. The common refresh timer wakes at the next local or UTC boundary. The career board retains its own local day.

1. Rotate at local midnight. Use the local calendar date converted to an ordinal day.
   Refresh the visible board on mount, at midnight and on returning to the page.
   Assign a flight to the day it ends. Keep the latest recorded board if the device date
   moves backwards so returning to a previously paid day cannot pay it again.
   Preserve that date through purchases after midnight, even if the new board
   still has no progress. Keep the extra save field optional before the first
   completed flight.
2. Determine the difficulty from owned Fuel and Propulsion levels. Keep the board fixed
   for the day across purchases, reloads after earning progress, reset and undo.
3. Count only completed career flights. Skipping a run, closing the page, restarting or
   playing in practice mode does not advance the goals. Track whole metres and count
   flights that travelled at least one metre. A positive target bonus counts as a hit.
4. Cap each progress counter at its goal. Pay each newly completed goal once on the
   same transaction as the run's target award. There is no claim action.
5. Store day, difficulty index and three counters with the career. Store the optional
   `courseCleared` flag when a board replaces the target goal. Derive the goals
   and rewards from configuration on load. Ignore invalid fields and never trust
   persisted award amounts. Existing saves without this record remain valid.

## 3. Parameters

The lower of the two owned levels determines the highest applicable row.

| Level | Distance unit (m) | Base reward (USD) |
|---:|---:|---:|
| 0 | 50 | 2 |
| 4 | 120 | 5 |
| 10 | 250 | 14 |
| 16 | 600 | 50 |
| 22 | 1,200 | 140 |
| 28 | 3,000 | 500 |
| 34 | 6,000 | 1,000 |
| 40 | 12,000 | 2,000 |

| Goal | Requirement | Reward multiplier |
|---|---|---:|
| Flights | Finish 3 runs of at least 1 m | 1 |
| Total distance | Accumulate 4 distance units | 2 |
| One run | Reach 2 distance units in a single attempt | 2 |
| Repeat | Reach 1 distance unit in each of 2 attempts | 2 |
| Target | Hit any course target once | 3 |

When all ten career targets have been cleared, future boards replace the target
slot with the existing three-flight goal at the original slot's reward. Keep
the current board and any paid rewards unchanged on completion, reset, undo and reload.
Keep a saved three-flight replacement until the day changes. If undo brings back
a fully cleared course on another day, replace only an unfinished target goal.

Use day number modulo five, counting from 1970-01-01.

| Day | Goal 1 | Goal 2 | Goal 3 |
|---|---|---|---|
| 0 | Flights | Total distance | Repeat |
| 1 | Total distance | One run | Target |
| 2 | Flights | Repeat | One run |
| 3 | Repeat | Total distance | Target |
| 4 | Flights | Total distance | One run |

## 4. Interfaces

The wallet publishes the current `daily` board and the latest `dailyBonus`.
`refreshDaily()` updates the calendar without changing the wallet balance.
The `DailyChallenges` component receives the board, unit system, practice switch
and refresh callback. Use the same metre or foot formatting as the distance HUD.

## 5. Rendering and assets

Show a compact board with a calendar emblem, three labelled progress rows, their
dollar rewards and the daily completion count. Highlight the dollars still available
today, or show that all rewards have been paid. Clearly distinguish paid goals and
explain the practice restriction. Use the garage theme and keep numbers legible on
narrow screens.

## 6. Out of scope

Cross-device synchronization, anti-cheat services, multiplayer and leaderboards.

## 7. Acceptance criteria

- [x] Test local dates, rotation, scaling and all five goal counters.
- [x] Verify payout, retry, resume, malformed storage, reset, undo and clock rollback.
- [x] Verify accessible progress, imperial units, practice status and timer cleanup.

## Changelog
- 2026-12-19 — Added an independent daily flight card and verified both midnight boundaries.
- 2026-12-13 — Preserved the current three-flight goal across career reset and reload.
  Verified that undo after midnight keeps the day's goals achievable.
- 2026-12-13 — Verified the final target and subsequent three-flight slot retain
  their rewards and progress across reload.
- 2026-12-13 — Defined a playable replacement for subsequent days after course completion.

- 2026-12-13 — Implemented the five-day rotation and progress display. Verified
  simultaneous bonuses, all-paid state, rollover, clock rollback and automatic cleanup.
- 2026-12-13 — Specified rotating daily goals and automatic payouts for career attempts.
