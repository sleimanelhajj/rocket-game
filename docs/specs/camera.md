# Camera

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Pad, chase and replay framing follow hull length. For a breach cut to the platform. After the impact period use the animated workshop camera.
>
> Owner files include `src/render/camera/{distance-camera,flight-views}.ts, src/render/missile/fleet.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md) (`KinematicSnapshot`, `Pose`), [controls](controls.md), island-environment (`groundHeightAt`) |
| Owner files | Distance Run uses `src/render/camera/distance-camera.ts`, `src/render/camera/distance-camera.test.ts` and `src/config/progression.ts`. The shared camera uses `src/config/camera.ts`, `src/render/camera/chase-camera-math.ts`, `src/render/camera/chase-camera-rig.ts`, `src/render/camera/index.ts` and `src/render/camera/chase-camera-math.test.ts`. |

## 1. Purpose
Frame the player so direction, speed and terrain are readable. Distance Run frames the pad and opening separately before blending to the chase view with the same Three.js `PerspectiveCamera`.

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
3. From departure, blend directly from the rear view to the original base chase rig (§2.1–2.3). Use
   a quintic smoothstep over 1.35 seconds for position, field of view, look-ahead and vertical framing.
   Ease the pad's side offset to zero over the first 0.65 seconds with a separate quintic smoothstep.
   This keeps the angled standby composition and reduces apparent bank across the fins during departure.
   For straight travel the lateral offset must decrease monotonically. Preserve terrain clearance throughout.
4. Update the original chase rig from the first moving frame. Its smoothing state is local to Distance Run.
   At 1.35 seconds the rig supplies the complete chase view. Pause freezes motion and retry restores the rear view.
5. At ground contact, ease back along the approach to show falling debris. Frame the ground and roof together. Cut directly for reduced motion. Other impacts hold the last camera and FOV after rule 8.
   Re-aim at the exact final location and hold that view
   throughout the impact effects. The garage keeps its existing framing. The caller controls
   viewport and garage offsets.
6. A view aimed almost straight up or down can flip the screen by 180° as it crosses vertical. In Distance
   Run only, retain the last stable screen-up direction within 2° of vertical and ease back to the original
   roll between 2° and 6°. Keep the easing direction continuous if a small sideways movement carries the
   measured roll across ±180°. Apply this through the final impact view. Preserve position, viewing
   direction, field of view and projection. Reset on retry.
7. The steering view must use the same interpolated velocity, time and pose for the pad artwork
   and the chase target. Check smooth intermediate frames at 165 Hz. In both portrait and
   landscape, test left, rapid reversal and release with the actual Distance Run snapshot.
   The nose should lead into the visible turn, the player stays framed and the chase view
   matches Play at ordinary speeds after the opening. Do not add a second camera smoothing pass.
8. Above 75 m/s, move the smoothed eye and look-at by a share of the subject's
   interpolated displacement before applying the normal chase smoothing. Use cubic smoothstep
   from 0 at 75 m/s to full compensation at 200 m/s. Keep the original smoothing of
   turns and FOV. Use the last share on impact to move the eye once by the remaining
   displacement, then clear terrain and re-aim. Skip motion while paused and reset
   compensation on the pad. [Speed cue shake](speed-effects.md) is temporary and
   never enters the rig state.
9. At high speeds ease the eye backwards along its local Z axis after applying the chase
   rig, using the same interpolated speed as the chase. Leave the direction, field of view
   and underlying chase state intact. Ease back in as speed falls. Check terrain clearance
   at the shifted eye. Hold the final offset on impact, disable the pullback with reduced
   motion and leave the pad and Play unchanged.

### 2.6 Direct-hit framing

Owner files — `src/render/camera/{signature-impact,distance-camera,replay-impact}.ts`,
`src/render/camera/signature-impact.test.ts` and the two call sites in `src/game/app.ts`.

For a direct radar, hangar (including maintenance), headquarters or CityHQ command
strike, use the contact flash to cut to a three-quarter view. Keep the structure
centred and the camera still for the first 0.75 seconds, then ease back and up
within the existing impact period. Look across the hangar openings from the apron,
leave the opposite bay visible past an off-centre strike, and sight city towers
through a gap between neighbouring blocks. Include the roof, ground and contact
even on a narrow phone. Keep the eye outside oversized blasts at small radar sites.
Preserve terrain clearance. Reduced motion holds a single
composition. This controls framing only and leaves impact timing and shake alone.

Live and chase replay share a shot determined by elapsed impact time. Other replay
angles retain their original controls. The caller passes a direct target only,
excluding splash and the scripted finale. Ordinary targets keep the prior framing.

## 3. Parameters
Base settings are mirrored in `src/config/camera.ts`. Distance Run framing values live in `distance-camera.ts`.

| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| Distance Run movement compensation | 75 → 200 | m/s | 0..1 weight | Carry the eye and aim point together |
| Distance Run pullback | 200 → 1,020 | m/s | 0..1.4 m | Cubic smoothstep to the game speed cap, independent of frame rate |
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
  `camera`, `mode`, `setMode(mode, snap?)`, `updateChase(snapshot, dtS, displacement?)`, `updateLaunch(launcherPose, dtS)`,
  `setAspect(aspect)`, `reset()`, `dispose()`.
- The camera is exported via `src/render/index.ts`.
- `DistanceCamera` in `src/render/camera/distance-camera.ts` shares the perspective camera and terrain sampler.
  Call `new DistanceCamera(camera, groundHeightAt, reducedMotion?)` once, then `update(padPose, snapshot, ageS, dtS)` per render.
  Read the live reduced-motion media query by default.
  Use the interpolated snapshot, elapsed flight time in seconds (zero on the pad), and frame delta in seconds.
  During effects call `impact(finalPosition, size, age, directTarget)` each frame.
  Pass the same optional target as the final argument of `frameReplayImpact`.

## 5. Rendering / Assets
No camera assets. [Speed cues](speed-effects.md) apply their own transient camera rotation.

## 6. Out of scope (this stage)
Orbit/free camera, cockpit/nose view, collision with terrain between camera and missile (only the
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
- [x] Up to 75 m/s after the opening, camera position, rotation and FOV match the base chase rig outside the vertical band.
- [x] Repeated near-vertical crossings keep the screen upright, including on pause and impact. The view
  returns to the original chase orientation outside the band.
- [x] In a 2.5-second starter run at 60 Hz, at least one second uses the full chase view.
- [x] Distance Run looks forward over the player's back with a small side offset. It eases directly into
  chase framing without swinging sideways, jumping on departure or drifting on pause.
- [x] At ordinary speeds, impact framing keeps the final location centred while preserving the last eye position and FOV.
- [x] At 30 and 60 Hz, keep the subject in view at up to 1,020 m/s and keep the final
  explosion centred without drifting during playback. Check partial compensation, pause and retry.
- [x] At high speed, verify pullback and its reversal, terrain clearance, live reduced motion and no drift in turns.

## 8. Open questions
- Should the chase camera bank slightly with missile roll? (Stage 2 feel pass.)

## 9. Camera checks

At 30 and 60 Hz a synthetic turn accelerating from 200 to 1,020 m/s stays
within 0.1 horizontally and 0.4 vertically of screen centre in normalized
device coordinates at 390×844. Relative position, rotation and FOV match
an independent chase rig following the same turns at a stationary origin.
The impact check advances the final position by one frame of motion and
confirms the eye follows exactly once, including a 34 m step at 30 Hz.

### Steering replay before the 40-level revision

Distance Run feeds the shared chase rig an interpolated frame from `src/sim/arc-run.ts`
via `src/game/app.ts`. A flat, fully upgraded replay at 390×844 and 60 Hz held A for
0.4 seconds from 2 seconds, then D for 0.5 seconds, then released. Summing absolute camera
rotation from 2.0–3.6 seconds gave 92.61° before and 2.75° after the input fix.
Peak horizontal drift from screen centre fell from 25.87 to 0.51 pixels.
The local camera sweep checked 1,152 scenarios at 30, 60 and 165 Hz through the first
eight seconds or contact. No clipping or flips occurred in the sampled frames.

### View distance and terrain streaming

Set the active camera's far plane at startup and whenever the view distance changes.
Use the configured view distance times `GAME_CONFIG.cameraFarMultiplier` and refresh the
projection matrix. The terrain renderer reads the same camera. Preserve the current framing.

## Changelog

- 2026-12-20 — Implemented earlier centring in `src/render/camera/distance-camera.ts`. Verified the angled standby view, lateral movement, frame continuity and handoff to chase in `distance-camera.test.ts`.
- 2026-12-19 — Implemented the 0.75 s hold and gentle pullback through 2.9 s. Checked
  all seven sites in portrait and landscape, both authored CityHQ street sight lines,
  oversized radar blasts, reduced motion, replay parity and manual replay views.
- 2026-12-19 — Specified the short direct-hit hold and the shared live and chase replay framing.
- 2026-12-13 — Verified reversible projection changes at 3 and 12 km while keeping the existing launch and chase framing.
- 2026-12-13 — Specified projection updates when the view distance changes during a session.
- 2026-12-12 — Implemented the high-speed eye offset and checked pause, reduced motion, reversal,
  terrain clearance and turning at 30 and 60 Hz. All 24 Distance Run camera tests passed.
- 2026-12-12 — Specified a bounded, reversible pullback for the Distance Run chase camera.
- 2026-12-12 — Added and tested Distance Run movement compensation, including the final frame,
  while preserving the original response through 75 m/s.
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

### 2026-12-18 — Ground impact framing (implemented)

Owner files — `src/render/camera/distance-camera.ts`, `src/game/app.ts`. Pull back with the scaled blast while keeping the point of contact in view. Raise the look point gradually as the cloud rises. Fit the vertical extent in landscape and allow for the horizontal extent in portrait. Keep the incoming view direction. Checked the red flash and late smoke on the same city impact in Chrome at both orientations.

### Ground shake — implemented

Owner files — `src/render/camera/event-motion.ts`, `src/game/app.ts`. Keep the starter response subtle. Increase amplitude and decay time continuously with both Warhead and Radius. Account for the automatic pullback, limit peak excursion, respect pause and reduced motion, restore orientation after each frame and stop before results. Account for actual building heights in framing.

- 2026-12-18 — Added impact shake that grows in strength and duration across both upgrade tracks. Tested motion limits, pause, restoration and reduced motion.
