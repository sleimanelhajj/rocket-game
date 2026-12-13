# Distance Run peak statistics and personal-best ghost

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Career](career.md), [Arcade run](arc-run.md), [Screens](screens.md), [Game composition](game-composition.md) |
| Owner files | `src/core/flight-history.ts`, `src/sim/arc-run.ts`, `src/game/flight-history.ts` and its test, `src/game/arc-session.ts`, `src/game/app.ts`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.{tsx,css}`, `src/ui/app-shell/app-shell.test.tsx`, `src/game/distance-goals.test.tsx`, `src/render/missile/flight-ghost.ts` and its test |

## 1. Purpose

Show peak statistics after the Distance Run impact animation. Let the player race
their own best recorded run in the same world. This feature has no effect on simulation,
scoring, purchases, targets or the sandbox.

## 2. Behaviour

1. Clear the previous report on Play or Retry. From launch to the final simulation
   tick, retain the greatest speed, altitude above terrain or water and horizontal
   distance from the pad. Count peaks between replay frames, even when the player
   turns back. Compare records using the furthest whole metre.
2. Record only the visible pose for ghost playback, including launch and the final
   frame even between intervals. Read the orientation without touching the render
   interpolation buffer. Pause and impact playback add no frames. Practice needs
   only three running maxima, with no pose recording or history arrays.
3. Present the top speed and highest altitude in plain text using m/s and metres
   or mph and feet. Show the furthest distance once in the existing result header.
   Omit charts, timeline controls, elapsed time and fuel readings from the summary.
4. Replay the best career run against the active flight's interpolated elapsed time,
   including in practice. Never replace the ghost during an active attempt. Ignore
   lower scores and ties except to seed a missing replay at an existing best.
   Closing a career flight saves a qualifying track, including interrupted runs that
   the wallet counts. Practice gets a summary without ever saving a record.
5. Save one compact validated replay matching the wallet best. Ignore invalid or
   incompatible saves and keep playing in memory on unavailable storage. Reset and
   undo retain the best and ghost. A separate optional visibility switch defaults
   on and survives reload, even if the saved trajectory is malformed.

## 3. Parameters

| Name | Value | Notes |
|---|---|---|
| Initial replay spacing | 0.1 s | Six simulation steps at 60 Hz |
| Maximum replay frames | 2,048 | Double the interval by dropping alternating frames when full |
| Replay precision | milliseconds, centimetres, 4 quaternion decimals | Normalize on playback |
| Trail | 12 points | Reuse the position buffer during playback |
| Storage | `missile-launcher:ghost:v1`, `missile-launcher:ghost-enabled:v1` | Browser local, separate from career |

## 4. Interfaces

`createFlightHistory(bestMetres)` offers `begin(bestMetres, practice)`, `record(run)`,
`close()`, the active ghost and view signals. The UI receives a read-only `FlightReport`
containing only `peakSpeedMps`, `peakAltitudeM` and `peakDistanceM`.
The renderer receives a `GhostTrack` or null. Neither layer imports the game recorder.

## 5. Rendering / Assets

Use the existing Blender model for a translucent cyan ghost, sharing geometry and
omitting live effects. Interpolate positions and rotations between keyframes. Draw
a short trail using one reusable buffer. Hide before launch, after the replay ends
and outside Distance Run. Dispose only owned resources.

## 6. Out of scope

Online leaderboards, a multi-run archive and any changes to vehicle handling.

## 7. Acceptance criteria

- [x] Exact first and terminal points, true peaks, backtracking and bounded long runs.
- [x] Best replay survives reload, practice and ties. Reset retains the same best and replay key.
- [x] Invalid data fails safely and a damaged recording leaves the visibility preference intact.
- [x] Report only the three maxima, including in practice. Keep SI values for both UI unit systems.
- [x] Ghost pose interpolates, hides predictably and never mutates the source model.
- [x] Fixed-step recording preserves the interpolated render frame throughout a complete attempt.

## Changelog

- 2026-12-13 — Replaced time series with three running maxima. Practice collects
  no replay frames. Verified 68 recorder, playback and arcade tests, including
  between-frame peaks, a 30,000-step replay and zero extra HUD snapshots.
- 2026-12-13 — Specified a plain text peak summary and removed the chart data requirement.
- 2026-12-13 — Implemented the recorder, chart timeline and cyan personal-best ghost.
  Verified 11 focused tests including a 30,000-step recording, interrupted runs,
  corrupt saves, exact terminal readings, shared geometry cleanup and replay interpolation.
- 2026-12-13 — Specified impact charts and personal-best playback before implementation.
