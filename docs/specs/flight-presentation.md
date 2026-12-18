# Flight presentation

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Replay uses the original sortie’s vehicle and timing even if the player bought a new one after landing. Stage visibility can seek backwards. Live debris simulation stays suspended.
>
> Owner files include `src/render/camera/flight-views.ts, src/render/missile/fleet.ts, src/game/app.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [HUD](hud.md), [Game composition](game-composition.md), [Sky and weather](sky-weather.md), [Run audio](run-audio.md) |
| Owner files | `src/config/flight-options.ts`, `src/game/{flight-presentation,flight-presentation.test,app,arc-session}.ts`, `src/render/camera/flight-views.ts`, `src/ui/app-shell/{types.ts,app-shell.tsx}`, `src/ui/course-view.fixture.ts`, `src/ui/hud/{flight-options.tsx,flight-options.css,flight-options.test.tsx,hud.tsx}`, `src/ui/screens/crash-screen.tsx`, `src/ui/app-shell/app-shell.test.tsx`, `src/render/missile/{missile-view,vehicle-models.test}.ts` |

## Flight options

Both modes offer an accessible View menu on the pad and in flight. Choose Chase (the original default), Profile, Wide or Orbit, optional cockpit instruments instead of plain digital speed and altitude, environmental sound, time of day and weather. Preserve unit preferences, speed warnings and pause. Save choices independently of careers on this device. Sanitize fields and handle unavailable storage. The pad and original impact camera stay intact. Alternate views use the same scene, stable world up and safe ground clearance. The daylight and weather clocks stop during pause and while hidden. Renderer wind animation can continue. Environmental audio defaults on for a fresh profile. Honour a saved off selection. Cockpit instruments default off. Store all choices in `flight.presentation.v1` using local storage.

## Cinematic replay

After the usual impact delay show centered results and a Replay action alongside the normal restart path in both modes, including practice. No automatic replay. Sample only the current flight in memory, with bounded storage, first and last poses preserved, including short flights. Interpolate position and orientation during playback. Default to a cinematic orbit with selectable angles, elapsed time, pausing, seeking, restart and exit back to the same results. Respect reduced motion. Hide live overlays and prevent new simulation steps, sounds, scoring, achievement updates and career changes. Drop the recording on a new attempt or leaving results. Playback reconstructs the path and visible model. Omit short-lived particles and audio. Sample at 20 Hz until reaching 4,096 frames, then keep alternate samples and double the sampling interval. Hold the final pose for inspection.

Use the installed Three.js camera and [quaternion interpolation](https://threejs.org/docs/pages/Quaternion.html) facilities, following the [Three.js camera example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_camera.html). No external services or new packages.

### Results and input continuity

Keep the finished report and the current workshop tab intact under replay, including purchases made after impact. Settle cleared scenery once the animation ends. Selecting a view with the mouse leaves Space available for launch. A user enabling environmental audio hears it on that gesture. On a narrow portrait screen reserve a separate row for the course picker above the cockpit dials and clear the throttle area.

Save the cosmetic controls in each sampled frame. Preserve the original impact backdrop when playback ends. Seeking through a model animation must never spawn additional debris.

## Acceptance checks

- [x] Preserve the first and last pose on short and long flights. Seek both ways with no new awards or debris.
- [x] Restore saved choices on reload and keep the game playable when storage is unavailable.
- [x] Verify cockpit dials and View menu placement at 390 × 844 and 844 × 390, and check centered results after impact.

## Changelog
- 2026-12-15 — Enable environmental sound on first play and preserve saved choices.
- 2026-12-13 — Implemented and checked the options across both modes, the full Distance Run replay flow and portrait and landscape layouts.

- 2026-12-13 — Specify independent presentation preferences and a read-only replay.
