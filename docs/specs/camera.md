# Camera

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md) (`KinematicSnapshot`, `Pose`), [controls](controls.md), environment-sandbox (`groundHeightAt`) |
| Owner files | Distance Run uses `src/render/camera/distance-camera.ts` and `src/render/camera/distance-camera.test.ts`. The shared camera uses `src/config/camera.ts`, `src/render/camera/chase-camera-math.ts`, `src/render/camera/chase-camera-rig.ts`, `src/render/camera/index.ts` and `src/render/camera/chase-camera-math.test.ts`. |

## 1. Purpose
Frame the player so direction, speed and terrain are readable. The sandbox has a side view at the pad and a chase
view in flight. Distance Run uses separate framing on the pad and during the opening, then returns to the
sandbox chase view. Both use the same Three.js `PerspectiveCamera`.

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

### 2.5 Distance Run framing
1. On the pad look forward down the course, over the back of the player. Leave enough lateral offset to see
   a little of the side. Relative to the interpolated subject position, place the eye 19 m behind along the
   pad's horizontal heading, 5 m to its right and 3.5 m higher. Keep world up.
2. Scale those offsets by `max(1, 0.68 / aspect)` for narrow phones. Use a 50° vertical field of view and
   centre the subject horizontally, 36% down the screen, leaving the lower part clear for the launch controls.
3. From departure, blend directly from the rear view to the original sandbox chase rig (§2.1–2.3). Use
   one quintic smoothstep over 1.35 seconds for position, field of view, look-ahead and vertical framing.
   For straight travel the lateral offset must decrease monotonically. Preserve terrain clearance throughout.
4. Update the original chase rig from the first moving frame. Its smoothing state is local to Distance Run.
   At 1.35 seconds the rig supplies the complete chase view. Pause freezes motion and retry restores the rear view.
5. On impact, hold the last camera position and FOV. Re-aim at the exact final location and hold that view
   throughout the impact effects. The garage and sandbox keep their existing framing. The caller controls
   viewport and garage offsets.
6. A view aimed almost straight up or down can flip the screen by 180° as it crosses vertical. In Distance
   Run only, retain the last stable screen-up direction within 2° of vertical and ease back to the original
   roll between 2° and 6°. Keep the easing direction continuous if a small sideways movement carries the
   measured roll across ±180°. Apply this through the final impact view. Preserve position, viewing
   direction, field of view and projection, and leave the sandbox camera untouched. Reset on retry.
7. The steering view must use the same interpolated velocity, time and pose for the pad artwork
   and the chase target. Check smooth intermediate frames at 165 Hz. In both portrait and
   landscape, test left, rapid reversal and release with the actual Distance Run snapshot.
   The nose should lead into the visible turn, the player stays framed and the chase view
   matches Play after the opening. Do not add a second camera smoothing pass.

## 3. Parameters
Sandbox settings are mirrored in `src/config/camera.ts`. Distance Run framing values live in `distance-camera.ts`.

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
- The sandbox camera is exported via `src/render/index.ts`.
- `DistanceCamera` in `src/render/camera/distance-camera.ts` shares the perspective camera and terrain sampler.
  Call `new DistanceCamera(camera, groundHeightAt)` once, then `update(padPose, snapshot, ageS, dtS)` per render.
  Use the interpolated snapshot, elapsed flight time in seconds (zero on the pad), and frame delta in seconds.
  During the impact effects call `impact(finalPosition)` each frame instead.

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
- [x] Distance Run keeps the projected subject in frame through steep starts and turns in portrait and landscape.
- [x] The pad view leaves room for controls and returns exactly on retry. The follow view respects terrain clearance.
- [x] After the opening, camera position, rotation and FOV match the sandbox chase rig outside the vertical band.
- [x] Repeated near-vertical crossings keep the screen upright, including on pause and impact. The view
  returns to the original chase orientation outside the band.
- [x] In a 2.5-second starter run at 60 Hz, at least one second uses the full chase view.
- [x] Distance Run looks forward over the player's back with a small side offset. It eases directly into
  chase framing without swinging sideways, jumping on departure or drifting on pause.
- [x] Impact framing keeps the final location centred while preserving the last eye position and FOV.

## 8. Open questions
- Should the chase camera bank slightly with missile roll? (Stage 2 feel pass.)

## 9. Steering replay
Distance Run feeds the shared chase rig an interpolated frame from `src/sim/arc-run.ts`
via `src/game/app.ts`. A flat, fully upgraded replay at 390×844 and 60 Hz held A for
0.4 seconds from 2 seconds, then D for 0.5 seconds, then released. Summing absolute camera
rotation from 2.0–3.6 seconds gave 92.61° before and 2.75° after the input fix.
Peak horizontal drift from screen centre fell from 25.87 to 0.51 pixels.
The local camera sweep checked 1,152 scenarios at 30, 60 and 165 Hz through the first
eight seconds or contact. No clipping or flips occurred in the sampled frames.

## Changelog
- 2026-12-12 — Tested projection during A/D reversals, parity with Play and transition
  continuity at 165 Hz. The shared chase rig and camera settings are unchanged.
- 2026-12-12 — Stabilised Distance Run camera roll near vertical. Added tests for both vertical directions,
  paused frames, sideways jitter when leaving the transition and the final impact view.
- 2026-12-12 — Distance Run now looks forward from behind and slightly to the right. A single 1.35-second
  blend leads directly into the original chase view. Added continuity, heading, pause and retry checks.
- 2026-12-12 — Shortened the Distance Run opening to 0.65 seconds and completed the transition at 1.35 seconds.
  The default Island 01 run at 60 Hz now shows 74 frames of full chase, up from 10. The initial view is unchanged.
- 2026-12-12 — Distance Run returns to the original chase rig after the opening and centres the final point
  during impact effects. Added tests for the handoff, pause, retry and impact framing.
- 2026-12-12 — Added Distance Run framing and projection tests at 320×568, 390×844, 568×320 and 1920×1080.
- 2026-12-09 — created (draft)
- 2026-12-09 — implemented: pure chase/launch math + `ChaseCameraRig`; 13 tests (smoothing framerate independence, ground clamp, FOV).
