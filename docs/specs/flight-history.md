# Distance Run peak statistics

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Career](career.md), [Arcade run](arc-run.md), [Screens](screens.md), [Game composition](game-composition.md) |
| Owner files | `src/core/flight-history.ts`, `src/game/flight-history.ts` and its test, `src/game/arc-session.ts`, `src/game/app.ts`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.{tsx,css}`, `src/ui/course-view.fixture.ts`, `src/game/distance-goals.test.tsx`, `scripts/round-check.mjs` |

## Behaviour

Clear the report on Play and Retry. From launch through the last simulation
tick, retain only the maximum speed, height above terrain or water, and
distance from the pad. Keep the same report for practice and career attempts.
Keep the best score in the career wallet and the player's explicit last-flight
replay in the presentation layer. Remove the personal-best ghost, its garage
switch and the saved track writer. Leave stale browser keys untouched and
never read them. Do not sample poses for history.

## Interfaces

`createFlightHistory()` exposes `begin()`, `record(run)`, `close()` and
`view.report`. Store SI values and format in the chosen units in the UI.

## Acceptance

Verify backtracking, fixed-step peaks, practice isolation, career save,
absence of ghost storage and controls, retry, and last-flight replay.

## Changelog

- 2026-12-18 — Removed the ghost mesh, pose recorder and workshop switch. Preserved career bests, last-flight replay and peak reports.

- 2026-12-18 — Specified removal of the personal-best ghost and recording.

- 2026-12-13 — Replaced time series with three running maxima. Practice collects
  no replay frames. Verified 68 recorder, playback and arcade tests, including
  between-frame peaks, a 30,000-step replay and zero extra HUD snapshots.
- 2026-12-13 — Specified a plain text peak summary and removed the chart data requirement.
- 2026-12-13 — Implemented the recorder, chart timeline and cyan personal-best ghost.
  Verified 11 focused tests including a 30,000-step recording, interrupted runs,
  corrupt saves, exact terminal readings, shared geometry cleanup and replay interpolation.
- 2026-12-13 — Specified impact charts and personal-best playback before implementation.
