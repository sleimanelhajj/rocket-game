# Destruction sandbox and daily scenarios

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `src/config/scenarios.ts`, `src/game/{arc-session,scenarios,play-modes.test}.ts`, `src/ui/app-shell/{app-shell.tsx,types.ts}`, `src/ui/screens/{garage,play-modes,daily-challenges}.tsx`, `src/ui/screens/play-modes.css`, `src/ui/hud/career-hud.tsx` |
| Stage | 1 |
| Depends on | [Arc run](arc-run.md), [Career](career.md) |

## 1. Purpose
Let players explore destruction after victory and try a different loaner each day.

## 2. Behaviour
1. Require career credit for headquarters (30) for sandbox. Allow every vehicle with maximum upgrades, optional unlimited fuel and the usual nuclear compatibility. Preserve damage and craters across retries and vehicle changes. Restarting sandbox clears them.
2. Offer a UTC scenario to all players. Lock the loaner at its own upgrade caps. Score whole metres on flight finish, using furthest range, peak height above ground, or closest ground impact to the requested range. Water misses the landing band. Retry on a clean map.
3. Keep a local best per UTC day, independent of career. Keep the same challenge through flight and results. Refresh on next attempt or garage entry. Survive blocked storage in memory.
4. Both modes use practice isolation. Suppress campaign goals, shield and defence. Award no money or career daily progress. Return to the career garage with owned equipment and saved scenery.

## 3. Parameters
| UTC epoch day mod 5 | Loaner | Objective |
|---|---|---|
| 0 | 122mm | Reach 750 m |
| 1 | Tomahawk | Climb 600 m |
| 2 | Khorramshahr | Impact at 4,500 ± 350 m |
| 3 | Sejjil | Reach 7,000 m |
| 4 | Sarmat | Climb 3,000 m |

## 4. Interfaces
CareerView exposes mode, sandboxUnlocked, scenario and scenarioScoreM. startSandbox, startScenario and exitMode operate in garage and results.

## 5. Rendering / Assets
Reuse existing scenery and vehicles. Show the selected sandbox rocket only once. Show the best daily result once when the latest flight equals it. Keep the daily goal visible in the HUD with the correct units. Refresh the open workshop at UTC midnight for the daily flight and at local midnight for the career board. Keep completed results until the next launch.

## 6. Out of scope
Online leaderboards and persistent sandbox saves.

## 7. Acceptance criteria
- [x] Gate sandbox on career victory. Preserve scars until restart. Restore career on exit.
- [x] Rotate loaners at UTC midnight, persist the best eligible result and leave the wallet untouched.

## 8. Open questions
None.

## Changelog
- 2026-12-19 — Added the daily card, sandbox controls, mode HUD and matched site views. Verified mode selection, flight, reset and career return in isolated Chrome profiles.
- 2026-12-19 — created.
- 2026-12-19 — implemented sandbox, UTC rotation and separate local records. Island tests clear the first two scenarios at 45° and the remaining three at 27° with neutral steering.
