# Game Composition (wiring, run flow, loop)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md), [flight-model](flight-model.md), [environment-sandbox](environment-sandbox.md), [controls](controls.md), [camera](camera.md), [screens](screens.md), [hud](hud.md), [settings](settings.md) |
| Owner files | `src/game/app.ts`, `src/game/session/**`, `src/game/loop/raf-driver.ts`, `src/config/game.ts`, `src/config/launcher.ts`, `src/main.ts`, `src/main.css` |

## 1. Purpose
The composition root. Connects settings → world → renderer → input → flight session → views → UI. Contains wiring only; logic lives in modules.

## 2. Run flow
The **UI state store** (`src/game/stores/ui-state.ts`, see [screens](screens.md)) is the single source of truth for the run lifecycle: `menu → flight → paused / crashed / settings`.
1. `ui.runId` changes (Play / Restart) → `session.reset()`, `input.resetThrottle()`, camera snaps to launch framing.
2. While `screen === 'flight'` the sim steps. Missile starts `onLauncher`; **launch** control fires it.
3. Session event `launched` → camera switches to chase.
4. Session event `crashed` → `ui.crash(cause)` → crash screen.
5. `Esc` / `P` toggles pause during flight.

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
| fpsSmoothing | 0.05 | FPS readout EMA |

Per render frame: interpolate missile pose (`interpolateSnapshot`, alpha from loop) → update missile view → camera (launch or chase) → `env.update(focus)` → render → HUD publish (≤ 20 Hz) → touch visuals (touch devices only).

## 6. DOM layout
`#app.game-root` (touch-action none) → `.game-root__canvas` (renderer canvas) + `.game-root__ui` (Preact app shell). `TouchSource` listens on `#app`; touch visuals are `pointer-events: none`.

## 7. Acceptance criteria
- [x] Session: launcher pose, single launched/crashed events, reset, HUD (tests)
- [x] Mapping tables (tests); interpolation (tests)
- [x] Verified in browser (WebGPU and `?webgl=1`): menu → play → launch → fly → crash screen → restart
- [ ] Verified on a real phone (touch)

## Changelog
- 2026-12-09 — created and implemented; dropped a separate run-state machine in favour of the UI store to avoid duplication
- 2026-12-09 — launcher heading 0° → 180° so launches face the Blender island's mountains; world now comes from `loadTerrainWorld()` (authored island, procedural fallback)
- 2026-12-11 — rocket effects wired (`createRocketEffects`, `createScenePresenter` replaces `renderer.render`); crash screen delayed by `crashScreenDelayS` 1.6 s via `createCrashDelay`
- 2026-12-11 — game flies `TOMAHAWK`; launcher 45° / 3.6 m; `boosterSeparated` event → `fx.boosterSeparated`; `toPropulsionVisual` feeds view + effects; `missileView.debris` added to the scene and `missileView.reset()` on restart
