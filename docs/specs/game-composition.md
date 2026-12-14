# Game Composition (wiring, run flow, loop)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md), [flight-model](flight-model.md), [environment-sandbox](environment-sandbox.md), [controls](controls.md), [camera](camera.md), [screens](screens.md), [hud](hud.md), [settings](settings.md) |
| Owner files | `vite.config.ts`, `src/game/load-distance-world.ts`, `src/game/distance-relief.worker.ts`, `src/render/environment/{sandbox-environment.ts,deferred-terrain.test.ts}`, `src/config/progression.ts`, `src/ui/app-shell/types.ts`, `src/game/mode-navigation.test.tsx`, `src/game/player-input.ts`, `src/game/player-input.test.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/game/arc-session.test.ts`, `src/game/stores/ui-state.ts`, `src/game/stores/hud-store.ts`, `src/game/stores/hud-store.test.ts`, `src/game/session/**`, `src/game/loop/raf-driver.ts`, `src/config/game.ts`, `src/config/launcher.ts`, `src/main.ts`, `src/main.css`, `src/game/{distance-goals.test.tsx,flight-history.ts}`, `src/render/environment/course-view.ts`, `src/render/missile/flight-ghost.ts`, `index.html`, `src/game/{flight-presentation,flight-presentation.test}.ts`, `src/render/environment/{sky-weather,civilian-scenery}.ts` |

## Optional Distance Run

Forward the second burst event from the effects update to [run audio](run-audio.md)
once at the presentation time of the flash. Do not schedule a second wall timer.
Publish the first Distance Run HUD snapshot directly after constructing the new run.
This keeps the next marker visible on retry regardless of reaction order.

Wire the [course](target-course.md), [daily challenges](daily-challenges.md) and
[flight history](flight-history.md) only into Distance Run. Track peaks on simulation steps,
record replay poses for career runs, show the previous best and close history with the wallet
on exit, and post any bonuses once on completion. Practice cannot change the saved record.
Preserve the original Play session, assets, rendering, camera rig and world. Distance Run alone
uses a [separate follow camera](camera.md), animated platform artwork and [upgrade layers](career-cosmetics.md).
Keep garage projection separate from the follow camera. Start each run at camera age zero and freeze
the displayed frame on pause. Restore the original pad presentation on return to Play.
The new menu action opens a garage. In distance mode drive the existing view with the
[arcade run](arc-run.md), the [career](career.md) and its own HUD. Only the active session advances.
A distance run starts on Play from the garage or Retry. Snapshot the current [practice](career.md)
options at that point, including all five independently selected upgrade levels.
The garage uses the preview levels immediately, while results retain
their original flight's model and payout. Ignore option changes in flight, pause or settings.
Keep practice distance in memory independently of the wallet. Clear both options on menu exit. Pause freezes the run and any delayed result.
Return to main menu clears distance mode. Isolate all savings and purchases from the sandbox.
Use the existing launch view in the garage with a projection offset to clear the panel.
The desktop shop reserves the right edge, so shift the backdrop left by 22% of the screen. On portrait
phones (≤760 CSS px wide), shift it up 46% to keep the original rocket above the shop. Remove this
offset on leaving the garage. The default benchmark still renders the original session.

Prepare the enlarged course once while the renderer and vehicle assets are loading. Reuse it on
every retry. Use the enlarged course and its launch pose for Distance Run only. Restore the original
environment, rig and launcher on leaving. Connect [audio](run-audio.md) to the simulation
and [speed cues](speed-effects.md) to the displayed frame. Restore the camera after every
draw. Reset transient effects on retry. A failed crossing uses the explosion burst in the air
and reports shockwave after the same delay as surface contact.

After Distance Run contact, close the wallet once and emit exactly one surface effect.
Pass the distinct ground, water, shockwave or bounds cause through to the effects system.
Update the camera before ordering the [ground billows](rocket-effects.md) for presentation. The session
owns a separate 2.5 s presentation clock. Draw the first visible impact frame at age zero.
Count at most 0.05 s per frame, pausing when hidden, paused or in settings. Play the effect at
65% speed during that interval. Hold the final camera through results and purchases, with no
garage projection shift. A new run or exit cancels the pending result. Leave sandbox timing intact.
The HUD shows the terminal state immediately. Show the stats only once the clock finishes.
Pass the active Distance Run target to the [tree visibility mask](vegetation.md) each frame
from departure to results. Clear it for the pad, garage, menu and sandbox.
Trigger the Distance Run damage presentation only after sustained movement above the
displayed limit. The second Structure purchase rules out this result. Ordinary turns
still reach the normal results panel. Keep the sandbox load display independent.
Pass the run's damage age into the original artwork overlay with its control level and live
steering. Freeze damage age on pause. A missing age clears the breakaway on retry or mode exit.
Allow the garage to reset or restore local cash, upgrades and cleared targets, guarded by the
active mode and screen. Recreate the garage preview and available course immediately.
Clear the previous marker and hit. Select the tank on reset and the first open site on undo.
Interpolate Distance Run velocity and display age alongside pose. Use this display age for
pad artwork and the chase transition. Hold the last rendered sample while paused and use
the exact terminal sample on impact. Simulation, scoring and charge use the tick clock.
Pass the interpolated position and active camera directly to the environment. Keep the camera
far plane in sync with live changes in view distance so the chunk budget covers the whole view.
Layers retaining a movement
reference for future frames must snapshot it only at a refill, never alias a moving vector.

## Startup performance

Start loading the base world and vehicle models alongside saved settings. Start the course
worker as soon as the world is available. Initialize the renderer and requested ground textures
as soon as graphics preferences resolve. Await the resources together before building the scene.
Skip the eight terrain layers entirely for Low terrain detail. On the first live switch to textured
terrain, load once, keep vertex colours until ready and apply only the latest detail level.
Release pending results after disposal. Missing files keep vertex colours while still
honouring the selected geometry detail, including after switching from Low.
Split the production runtime into cacheable chunks with one Three instance, targeting the
default 500 kB warning threshold. Preserve both WebGPU and WebGL2.

### Checked 2026-12-13

On a local production reload with Low terrain detail, the asset inventory contained no
terrain maps. Switching to Ultra loaded all eight, saving 2,245,972 bytes for users who stay
on Low. From the same local preview port, three automated reloads to a visible main menu took
1,507 / 656 / 565 ms on `957e5cc` and 909 / 564 / 561 ms after the changes. This includes
browser automation and cache effects. It is a small local sample, not a network load estimate.

The previous 1,131.57 kB JavaScript entry (327.80 kB gzip) became 201.35 kB for the app,
457.38 kB for Three core and TSL and 483.38 kB for the renderer and addons. Together they
use 333.19 kB gzip, plus a 2.48 kB worker before compression. The split lets browsers
reuse renderer files across app changes and clears the default warning. Initial compressed
JavaScript grew slightly.

## 1. Purpose
The composition root. Connects settings → world → renderer → input → flight session → views → UI. Contains wiring only; logic lives in modules.

## 2. Run flow
The **UI state store** (`src/game/stores/ui-state.ts`, see [screens](screens.md)) is the single source of truth for the run lifecycle: `menu → flight → paused / crashed / settings`, with `menu → garage → flight` for Distance Run.
1. `ui.runId` changes (Play / Restart) → `session.reset()`, `input.resetThrottle()`, camera snaps to launch framing.
2. While `screen === 'flight'` the sim steps. Missile starts `onLauncher`; **launch** control fires it.
3. Session event `launched` → camera switches to chase.
4. Session event `crashed` → impact playback → `ui.crash(cause)` → crash screen or Distance Run stats.
5. The mapped pause key/button or Escape toggles pause. See controls §9. Only read gameplay input during flight. Release pointer lock in menus.
6. If a browser policy blocks gamepad polling, keep other inputs usable. Recreate active devices on resume, retain throttle, calibrate tilt and discard held pad buttons.

## 3. Flight session — `src/game/session/flight-session.ts` (headless, tested)
- `createFlightSession({ world, pad, params, launcher })` → `{ missile, launcherPose, step(controls, dt) → SessionEvent[], reset(), hud() }`.
- Launcher pose = pad position + `railHeightM`, rotated by `elevationDeg` (nose up) and `headingDeg` (0 = +Z).
- Events: `{type:'launched'}` exactly once; `{type:'crashed', crash}` exactly once; nothing after crash.

| Launcher parameter | Value | Unit |
|---|---|---|
| elevationDeg | 45 | ° (ground-launched Tomahawk angle; see missile-tomahawk §2.6) |
| headingDeg | 180 | ° (faces north, toward the Island 01 ridge and gorge) |
| railHeightM | 3.6 | m |

## 4. Sim → UI mapping — `src/game/session/ui-mapping.ts`
| Missile phase | HUD phase |
|---|---|
| onLauncher | prelaunch |
| boost | boost |
| flight | cruise |
| falling | coast |
| crashed | crashed |

Crash cause: `outOfBounds → bounds`; otherwise out of fuel → `fuel`; `ground → terrain`; `water → water`.

## 5. Loop
| Parameter | Value | Notes |
|---|---|---|
| simStepSeconds | 1/60 | fixed sim tick |
| maxStepsPerFrame | 5 | spiral-of-death guard |
| rAF max frame gap | 0.25 s | tab switching |
| cameraFarMultiplier | 1.2 | far = fog distance × this |
| FPS sample window | 500 ms minimum | Count rendered frames over elapsed wall time in the [HUD publisher](hud.md). Reset on tab visibility change. |

Per render frame: interpolate missile pose (`interpolateSnapshot`, alpha from loop) → update missile view → camera (launch or chase) → `env.update(focus)` → render → HUD publish (≤ 20 Hz) → touch visuals (touch devices only).

## 6. DOM layout
`#app.game-root` (touch-action none) → `.game-root__canvas` (renderer canvas) + `.game-root__ui` (Preact app shell). `TouchSource` listens on `#app`; touch visuals are `pointer-events: none`.

## 7. Acceptance criteria
- [x] Session: launcher pose, single launched/crashed events, reset, HUD (tests)
- [x] Mapping tables (tests); interpolation (tests)
- [x] Verified in browser (WebGPU and `?webgl=1`): menu → play → launch → fly → crash screen → restart
- [ ] Verified on a real phone (touch)

## Development benchmark
The Vite dev entry may pass a benchmark to startGame (graphics-settings §8). Skip input/UI and the RAF
loop, apply the initial model pose, await the environment and dispose scene resources in a finally block.
The optional Distance Run benchmark switches the same environment and model origins as the game.
The production entry always uses normal startup.

## Startup and optional presentation

Display a static accessible loading panel immediately, update the real startup phase and fade to the first rendered scene. Respect reduced motion and expose startup failures. Wire [flight options and replay](flight-presentation.md), [sky](sky-weather.md) and Distance Run [civilian scenery](civilian-scenery.md) with cleanup.

## Changelog

- 2026-12-14 · See [Highland Drive and sky rings](highland-drive.md) for the driving mode, optional arcade objectives and graphics updates.
- 2026-12-13 — Added startup progress, separate live and replay rendering, and the shared weather clock with optional course landmarks.
- 2026-12-13 — Reset the garage selection and clear stale marker and contact state when the course changes on reset or undo.
- 2026-12-13 — Triggered the secondary cue from the effect clock and moved
  the initial HUD update into the new-run callback.
- 2026-12-13 — Route the actual hit to both effects and course rendering, share
  the presentation clock and filter future sessions by the active list of clears.
- 2026-12-13 — Replaced the fixed practice preset with editable levels for the next attempt and reduced the report to peak values.
- 2026-12-13 — Connected Distance Run scenery, report, ghost and bonuses. Verified that the wallet saves first and practice leaves career data unchanged.
- 2026-12-13 — Parallelized boot, moved course generation into a worker, deferred ground maps
  on Low and grouped shared renderer modules. Tested live switching and startup fallback.
- 2026-12-13 — Shared the course switch with the development benchmark. Verified a complete practice run and return to Play in the production preview.
- 2026-12-13 — Specified shared course switching and camera-aware terrain updates for the game and development views.
- 2026-12-13 — Implemented and tested independent practice switches. Retry takes the new settings and leaving Distance Run clears them.
- 2026-12-12 — Specified practice previews, per-run isolation and exit behaviour.
- 2026-12-12 — Routed land contacts to the dedicated Distance Run effect and checked the delayed results in the browser.
- 2026-12-12 — Specified separate ground and airborne effect dispatch and camera-dependent sorting.
- 2026-12-12 — Connect run audio, Mach effects, a dedicated impact cause and course switching.
- 2026-12-12 — Checked high-speed damage, continued earnings and the normal low-speed result with the single Structure purchase available.
- 2026-12-12 — Synchronized the pad and camera with the interpolated Distance Run pose.
  Guarded reset and undo in the garage and refreshed the model after either operation.
- 2026-12-12 — Connected breakaway animation to the run clock, removed the per-frame environment position copy and moved frame counting to the HUD publisher.
- 2026-12-12 — Implemented the visible Distance Run clock and contact-only results.
  Covered hidden frames, pause, purchases, restarts and exit to sandbox in session tests.
- 2026-12-12 — Specified impact playback and a persistent terminal view for Distance Run.
- 2026-12-12 — Integrated the independent camera, pad artwork and upgrade layers for Distance Run.
- 2026-12-12 — Added optional Distance Run routing, garage framing and an independent save lifecycle.
- 2026-12-12 — specified the career session as the only active game path.
- 2026-12-12 — verified in-browser keyboard remap, saved pause, reset and live hints, plus automated blocked-API and connected-pad selection tests.
- 2026-12-12 — wire live controls through `src/game/player-input.ts` and support pause edges.
- 2026-12-12 — specified dev-only fixed-camera entry and cleanup.
- 2026-12-09 — created and implemented; dropped a separate run-state machine in favour of the UI store to avoid duplication
- 2026-12-09 — launcher heading 0° → 180° so launches face the Blender island's mountains; world now comes from `loadTerrainWorld()` (authored island, procedural fallback)
- 2026-12-11 — rocket effects wired (`createRocketEffects`, `createScenePresenter` replaces `renderer.render`); crash screen delayed by `crashScreenDelayS` 1.6 s via `createCrashDelay`
- 2026-12-11 — game flies `TOMAHAWK`; launcher 45° / 3.6 m; `boosterSeparated` event → `fx.boosterSeparated`; `toPropulsionVisual` feeds view + effects; `missileView.debris` added to the scene and `missileView.reset()` on restart
