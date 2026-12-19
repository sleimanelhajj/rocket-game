# Flight presentation

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Replay uses the original sortie’s vehicle and timing even if the player bought a new one after landing. Stage visibility can seek backwards. Reconstruct [impact and debris](replay-impact.md) on the playback clock. Keep live staging suspended.
>
> Owner files include `src/render/camera/flight-views.ts`, `src/render/missile/fleet.ts` and `src/game/{app,flight-presentation,flight-presentation.test}.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [HUD](hud.md), [Game composition](game-composition.md), [Sky and weather](sky-weather.md), [Run audio](run-audio.md) |
| Owner files | `src/config/flight-options.ts`, `src/game/{flight-presentation,flight-presentation.test,app,arc-session}.ts`, `src/render/camera/{flight-views,replay-impact}.ts`, `src/game/replay-impact.ts`, `src/ui/app-shell/{types.ts,app-shell.tsx}`, `src/ui/course-view.fixture.ts`, `src/ui/hud/{flight-options.tsx,flight-options.css,flight-options.test.tsx,hud.tsx}`, `src/ui/screens/crash-screen.tsx`, `src/ui/app-shell/app-shell.test.tsx`, `src/render/missile/{missile-view,vehicle-models.test}.ts` |

## Flight options

Both modes offer an accessible View menu on the pad and in flight. Choose Chase (the original default), Profile, Wide or Orbit, optional cockpit instruments instead of plain digital speed and altitude, environmental sound, time of day and weather. Preserve unit preferences, speed warnings and pause. Save choices independently of careers on this device. Sanitize fields and handle unavailable storage. The pad and original impact camera stay intact. Alternate views use the same scene, stable world up and safe ground clearance. The daylight and weather clocks stop during pause and while hidden. Renderer wind animation can continue. Environmental audio defaults on for a fresh profile. Honour a saved off selection. Cockpit instruments default off. Store all choices in `flight.presentation.v1` using local storage.

## Cinematic replay

After the usual impact delay show centered results and a Replay action alongside the normal restart path in both modes, including practice. No automatic replay. Sample only the current flight in memory, with bounded storage, first and last poses preserved, including short flights. Interpolate position and orientation during playback. Default to a cinematic orbit with selectable angles, elapsed time, pausing, seeking, restart and exit back to the same results. Respect reduced motion. Hide live overlays and prevent new simulation steps, scoring, achievement updates and career changes. Drop the recording on a new attempt or leaving results. Playback reconstructs the path and visible model. Show the explosion and resulting rubble during the impact sequence. Sample at 20 Hz until reaching 4,096 frames, then keep alternate samples and double the sampling interval. Hold the final pose for inspection.

The last record accepts an optional `aftermathS` in seconds, default 0. Use 6 s for ground impact, 3 s for other impacts and 0 s for out-of-bounds endings. Extend the time display and scrubber by that duration without recording extra poses. Hold flight time `t` and pose at the final sample. During a positive extension, return `impactAgeS` from 0 at contact through the end of the extension. Return null during flight and for endings without an extension. Derive impact time from the replay cursor so pausing, seeking in either direction and restarting also control the explosion and rubble.

Record optional cues with each pose after the `aftermathS` argument. Copy approach intensity (default 0), defence phase (default idle), progress and evadedProgress (both default 0). Interpolate approach between samples. Hold each phase until its recorded transition and interpolate progress within that phase, including the 0 to 1 evasion over 0.6 s. Expose the four fields directly on each playback sample.

Only play the pre-impact whistle, blast and building collapse sounds during continuous forward playback. Suppress calls and all other gameplay audio. A sample is `continuous` when playback advances the cursor normally. Return false on the first sample after start, restart or manual seek, and for paused or zero-time updates. Scrubbing across contact must never trigger a blast.

Use the installed Three.js camera and [quaternion interpolation](https://threejs.org/docs/pages/Quaternion.html) facilities, following the [Three.js camera example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_camera.html). No external services or new packages.

### Results and input continuity

Keep the finished report and the current workshop tab intact under replay, including purchases made after impact. Settle cleared scenery once the animation ends. Selecting a view with the mouse leaves Space available for launch. A user enabling environmental audio hears it on that gesture. On a narrow portrait screen reserve a separate row for the course picker above the cockpit dials and clear the throttle area.

Save the cosmetic controls in each sampled frame. Preserve the original impact backdrop when playback ends. Seeking through a model animation must never spawn additional debris.

## Acceptance checks

- [x] Verify recorded cues and audio eligibility during playback, seeking, pause and restart.
- [x] Check impact timing, final pose, pause, reverse seek, restart and a subsequent flight without an impact sequence.
- [x] Preserve the first and last pose on short and long flights. Seek both ways with no extra awards or duplicated debris.
- [x] Restore saved choices on reload and keep the game playable when storage is unavailable.
- [x] Verify cockpit dials and View menu placement at 390 × 844 and 844 × 390, and check centered results after impact.

## Vehicle identity on replay

**Status** Implemented and tested · Owner files `src/game/{app,run-audio,run-audio.test}.ts`.

The last completed run supplies both the replay silhouette and [whistle](approach-sound.md). Use the recorded run for the entire lead-in, including when a different vehicle is available in the workshop.

## Changelog

- 2026-12-19 — Vehicle identity on replay.

- 2026-12-19 — Verified that replay reconstructs the [ring course](sky-rings.md) from the recorded attempt and never awards additional money.

- 2026-12-19 — Implemented and tested recorded approach and defence cues and continuous playback detection for replay audio.
- 2026-12-19 — Compact the replay controls to two rows in landscape to leave more room for ground effects. Confirmed portrait and compact landscape in Chrome.
- 2026-12-19 — Implemented and tested the Watch Replay timeline through impact, including seeks across contact and restarts.
- 2026-12-15 — Enable environmental sound on first play and preserve saved choices.
- 2026-12-13 — Implemented and checked the options across both modes, the full Distance Run replay flow and portrait and landscape layouts.

- 2026-12-13 — Specify independent presentation preferences and a read-only replay.
