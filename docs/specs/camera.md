# Camera

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md) (`KinematicSnapshot`, `Pose`), [controls](controls.md), environment-sandbox (`groundHeightAt`) |
| Owner files | `src/config/camera.ts`, `src/render/camera/**` (`chase-camera-math.ts` pure, `chase-camera-rig.ts` Three.js) |

## 1. Purpose
Frame the missile so the player can read direction, speed and terrain. Two modes in Stage 1: **launch** (side view of
the launcher before launch) and **chase** (behind and above the missile in flight). All camera math is pure and
tested; a thin Three.js rig applies it to a `PerspectiveCamera`.

## 2. Behaviour

### 2.1 Chase target (pure, per render frame)
1. **Heading direction `d̂`**: blend of the nose (`+Z` rotated by orientation) and the velocity direction `v̂`, weight
   `w = clamp(|v| / chase.velocityBlendSpeedMps, 0, 1)`: `d̂ = normalize(lerp(nose, v̂, w))`. At low speed (on the rail,
   just launched) the camera follows the nose; in flight it follows the flight path. If the blend degenerates
   (opposite vectors), use the nose.
2. **Desired position** = `p − d̂·distanceM + Ŷ·heightM` (world up; behind and above).
3. **Desired look-at** = `p + d̂·lookAheadM + Ŷ·lookHeightM`.
4. **Desired FOV** = `lerp(baseFovDeg, maxFovDeg, inverseLerp(fovSpeedMinMps, fovSpeedMaxMps, |v|))` — widens with speed.

### 2.2 Smoothing (framerate independent)
1. Each of position, look-at and FOV moves toward its target with exponential smoothing:
   `x += (target − x) · (1 − e^(−rate·dt))`. Two steps of `dt/2` equal one step of `dt` for a fixed target.
2. `dt` is the real render-frame delta, clamped to `maxDtS` (tab-switch spikes).
3. The first update after `reset()` / mode change with `snap = true` jumps straight to the target.

### 2.3 Ground safety
1. After smoothing, the camera position is clamped to `y ≥ groundHeightAt(x, z) + groundClearanceM`.
2. `groundHeightAt` is injected (default: flat ground at 0). Render/game passes the sim's `WorldQuery.groundHeightAt`.
   Water: the game may pass `max(ground, seaLevel)`.

### 2.4 Launch framing
Side view of the launcher (a `Pose`): position = `p + side·sideOffsetM + Ŷ·heightM − fwd·backOffsetM`, where `fwd` is
the launcher's `+Z` and `side` its `+X`, both rotated by orientation and flattened onto the ground plane. Look-at =
`p + Ŷ·lookHeightM`. FOV = `launch.fovDeg`. Same smoothing and ground clamp. On launch the game switches mode to
`chase` without snap, so the camera swoops from the side view behind the missile.

## 3. Parameters
Mirrored in `src/config/camera.ts`.

| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| `chase.distanceM` | 14 | m | 5..40 | Behind along `−d̂` |
| `chase.heightM` | 4 | m | 0..15 | Above (world Y) |
| `chase.lookAheadM` | 20 | m | 0..100 | Look-at ahead along `d̂` |
| `chase.lookHeightM` | 1 | m | 0..10 | |
| `chase.velocityBlendSpeedMps` | 30 | m/s | 1..100 | Speed at which `d̂` fully follows velocity |
| `chase.baseFovDeg` | 60 | deg | 40..80 | At/below `fovSpeedMinMps` (research §3.6) |
| `chase.maxFovDeg` | 75 | deg | 60..100 | At/above `fovSpeedMaxMps` |
| `chase.fovSpeedMinMps` | 50 | m/s | 0..200 | |
| `chase.fovSpeedMaxMps` | 340 | m/s | 100..1000 | ≈ Mach 1 |
| `smoothing.positionRatePerS` | 10 | 1/s | 2..30 | Research: spring ω 8–12 for low steering lag |
| `smoothing.lookAtRatePerS` | 14 | 1/s | 2..30 | |
| `smoothing.fovRatePerS` | 3 | 1/s | 0.5..10 | |
| `maxDtS` | 0.1 | s | — | dt clamp |
| `groundClearanceM` | 1.5 | m | 0.2..10 | |
| `launch.sideOffsetM` | 22 | m | 5..60 | |
| `launch.heightM` | 5 | m | 0..30 | |
| `launch.backOffsetM` | 6 | m | −20..30 | |
| `launch.lookHeightM` | 3 | m | 0..20 | |
| `launch.fovDeg` | 50 | deg | 30..80 | |
| `nearM` / `farM` | 0.5 / 20000 | m | — | Projection planes |

## 4. Interfaces
- Reads `KinematicSnapshot` (missile, interpolated per render frame) and `Pose` (launcher).
- Pure (`src/render/camera/chase-camera-math.ts`): `headingDirection`, `computeChaseTarget`, `computeLaunchTarget`,
  `fovForSpeed`, `smoothingFactor`, `dampScalar`, `dampVector3`, `clampAboveGround`, `createCameraState`,
  `stepCameraState`.
- `ChaseCameraRig` (`src/render/camera/chase-camera-rig.ts`): `constructor({ camera?, config?, groundHeightAt? })`,
  `camera`, `mode`, `setMode(mode, snap?)`, `updateChase(snapshot, dtS)`, `updateLaunch(launcherPose, dtS)`,
  `setAspect(aspect)`, `reset()`, `dispose()`.
- Exported via `src/render/index.ts`.

## 5. Rendering / Assets
No assets. Camera shake, underwater filter, cinematic kill-cam are later stages.

## 6. Out of scope (this stage)
Camera shake, orbit/free camera, cockpit/nose view, collision with terrain between camera and missile (only the
camera point is clamped), floating origin.

## 7. Acceptance criteria
- [x] Chase camera sits behind (along `−d̂`) and above the missile at the configured distance/height when settled.
- [x] At low speed the camera follows the nose; at speed it follows velocity.
- [x] Smoothing is framerate independent: two half-steps ≈ one full step.
- [x] Camera never goes below `groundHeightAt + groundClearanceM`.
- [x] FOV widens monotonically with speed from `baseFovDeg` to `maxFovDeg` and clamps outside the range.
- [x] Launch framing views the launcher from the side.

## 8. Open questions
- Should the chase camera bank slightly with missile roll? (Stage 2 feel pass.)

## Changelog
- 2026-12-09 — created (draft)
- 2026-12-09 — implemented: pure chase/launch math + `ChaseCameraRig`; 13 tests (smoothing framerate independence, ground clamp, FOV).
