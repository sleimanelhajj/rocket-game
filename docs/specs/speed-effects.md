# Distance Run speed cues

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Distance Run](arc-run.md), [Camera](camera.md), [Rocket effects](rocket-effects.md) |
| Owner files | `src/render/effects/speed-effects.ts`, `src/render/effects/speed-effects.test.ts`, `src/config/progression.ts`, `src/game/app.ts` |

## 1. Purpose

Make the approach to the game's Mach milestone legible even when the player
is looking at the vehicle instead of the HUD. A white veil signals the approach.
A single blue-white ripple marks the crossing. The camera settles completely while the bands fade.

The visual reference is [NASA's photograph of condensation](https://science.nasa.gov/image-article/apod-2007-august-19-a-sonic-boom/).
That cloud only forms under some conditions. [NASA's explanation of sonic booms](https://www.nasa.gov/blogs/quesst/2026/08/10/nasa-x-59-explainer-science-of-sonic-booms/)
describes pressure waves that continue at supersonic speed and are usually invisible.
Here the visible ripple, shake and lingering bands are deliberately stylized gameplay cues.

## 2. Behaviour

1. Only a Distance Run pose can show the effect. Keep menus, the garage and Play clear.
2. Smoothly raise the veil near the threshold. Limit the veil's lifetime
   even when the player holds speed just below the crossing. Above the threshold, fade
   the bands to zero. Never move the HUD.
3. The first frame reporting the threshold starts one expanding, fading ripple,
   including if the run ends on that frame or the crossing happened between frames.
   The simulation's sticky crossing flag takes precedence when supplied.
   The ripple follows the pose with a short rearward
   drift so a fast chase view can see it. Keep playing it through the impact sequence.
   Give one short, damped camera kick at the crossing, even on an airborne loss.
   Attenuate the kick with distance. Remove the attached veil on impact. Speed fluctuations cannot
   restart the timers, kick or ripple.
4. Visually freeze the veil and ripple at zero presentation delta. Skip camera motion
   while paused. A live OS or game reduced-motion preference disables shake, breathing and
   ripple expansion, leaving the soft crossing fade and speed cues.
5. Restore the camera's original orientation after rendering. A new run clears all
   state. Dispose the group, geometries and materials with the scene.

## 3. Parameters

| Parameter | Value | Unit | Notes |
|---|---|---|---|
| Speed marker | 340 | gameplay m/s | Shared `MACH_ONE` |
| Veil | 0.88 → 1 → 1.08 | × marker | Smooth onset, peak, transition to the wake |
| Veil opacity | 0.56 peak, 0.13 trailing | multiplier | Transition to the wake by 0.45 s after crossing even at a constant speed |
| Veil fade | 0.45 → 1.8 after crossing, 2.5 → 4.5 from onset | presentation seconds | Use the earlier fade. Hide the ribbons when their opacity reaches zero |
| Crossing kick | 0.004 horizontal, 0.008 vertical | radians | 11 Hz sine and 8 Hz cosine with 0.32 s quadratic decay |
| Distance attenuation | 40 → 120 | m | full strength at chase distance, smooth falloff to zero |
| Veil | 0.22–2.5 radius, +1.25 to −3.3 depth | scene units | Soft alpha profile, ±4% breathing at 2 Hz |
| Crossing | 0.65 | presentation seconds | Fade out over its lifetime |
| Crossing radius | 0.85 to 9, fixed at 3 for reduced motion | scene units | Rearward drift up to 3 |
| Radial subdivisions | 80 | per band | Shared across quality settings |

## 4. Interfaces

`createSpeedEffects(scene, camera)` returns `update(pose, speedMps, dtS, crashed, crossedMach?)`,
`restoreCamera()`, `reset()` and `dispose()`. Update after framing and restore immediately
after presentation. Presentation time includes the slowed visible impact playback.

## 5. Rendering and assets

Use at most two transparent radial ribbons with precomputed soft gradients in vertex
colours, depth test on, depth writes off and a single pass each. Hide idle ribbons.
Reuse geometry, materials and pose scratch space. No textures or post-processing pass.

## 6. Out of scope

Gameplay damage, audio, HUD state and changes to the vehicle or scenery are separate.

## 7. Acceptance criteria

- [x] Veil and wake fade away even at a sustained speed just below or above the marker.
- [x] The one-time kick settles within 0.32 s and vanishes at distance. No camera drift occurs after presentation.
- [x] The crossing appears once, expands, pauses, fades and survives immediate impact.
- [x] Motion preference, mode switches, frame restoration, retries and disposal are safe.

## Changelog
- 2026-12-15 — Limited motion to the crossing event, with distance falloff and the shared reduced-motion preference.
- 2026-12-12 — Observed the crossing ripple near Mach 1 and a clear view by Mach 2 in the browser.

- 2026-12-12 — Implemented the veil timeout, kick and steady vibration. All ten speed effect
  tests passed, including pauses, repeated crossings, immediate impact and late retries.
- 2026-12-12 — Specified the timed veil fade, one-time camera kick and sustained high-speed vibration.
- 2026-12-12 — Specified the Distance Run presentation cues before implementation.
- 2026-12-12 — Implemented two lightweight ribbons, transient camera movement and
  a crossing latch. Seven unit tests cover presentation behaviour and lifecycle.

## Sustained supersonic flight — implemented

Owner files — `src/render/effects/{speed-effects,speed-wake}.ts` and adjacent tests. Retain the one-shot crossing. Add sparse tapered air streaks streaming past the periphery above Mach 1. Their length, intensity and motion increase smoothly with speed. Keep the centre clear of streaks for steering. Reuse one mesh. Freeze at zero delta, hide for reduced motion, subsonic flight, impact and menus. Release on disposal.

- 2026-12-18 — Implemented a single reusable mesh for the supersonic wake. Checked the Mach 2.49 cruise view in Chrome and tested visibility, pause and disposal.
