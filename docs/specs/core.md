# Core (engine utilities & shared contracts)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md) |
| Owner files | `src/core/**`, `src/sim/world/types.ts` |

## 1. Purpose
Generic, game-agnostic building blocks and the **shared contracts** every module codes against. Pure TS, runs in Node.

## 2. Modules

### 2.1 Fixed-step loop — `src/core/loop`
`createFixedStepLoop({ stepSeconds, maxStepsPerFrame, onStep, onRender })`
1. `advance(elapsed)` adds elapsed time to an accumulator and calls `onStep(dt)` once per whole `stepSeconds`.
2. At most `maxStepsPerFrame` steps per call; after hitting the cap the leftover accumulator is clamped to one step (no spiral of death).
3. Always calls `onRender(alpha, elapsed)` with `alpha = accumulator / stepSeconds` for interpolation.
4. `setPaused(true)` stops stepping and clears the accumulator; render still runs.
The browser `requestAnimationFrame` adapter lives in `game/` (core stays DOM-free).

### 2.2 Event bus — `src/core/events`
`createEventBus<EventMap>()` → `on(type, handler) → unsubscribe`, `emit(type, payload)`, `clear()`. Fully typed per event map.

### 2.3 Math — `src/core/math`
`clamp`, `lerp`, `inverseLerp` (clamped), `moveTowards`, `DEG2RAD`, `RAD2DEG`, `createRng(seed)` (mulberry32; `next()` in [0,1), `range(min,max)`). **All gameplay randomness uses the seeded RNG** (replays/determinism).

### 2.4 Contracts — `src/core/contracts`, `src/sim/world/types.ts`
| Contract | Producer | Consumers |
|---|---|---|
| `ControlState` {pitch, yaw, roll ∈ [-1,1]; throttle ∈ [0,1]; launch, boost} + `NEUTRAL_CONTROLS` | `input/` | `sim/` |
| `Pose`, `KinematicSnapshot` (three `Vector3`/`Quaternion`; forward = +Z) | `sim/` | `render/` (camera, views) |
| `WorldQuery` {groundHeightAt(x,z), seaLevel, halfExtent} | `sim/world` | `sim/flight`, `render/camera` |

## 3. Parameters
| Name | Value | Unit | Notes |
|---|---|---|---|
| Sim step | 1/60 | s | set by `game/` from config |
| Max steps per frame | 5 | — | |

## 7. Acceptance criteria
- [x] Loop: steps per dt, alpha correct, step cap, pause (tests in `fixed-step-loop.test.ts`)
- [x] Event bus typed delivery + unsubscribe
- [x] RNG deterministic and in range; scalar helpers correct

## Changelog
- 2026-12-09 — created and implemented (test-first)
