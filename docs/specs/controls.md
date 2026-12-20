# Controls / Input

> **2026-12-18 · Current campaign** · The mouse and touch contract below supersedes the historical device reference. Only desktop WASD steering uses keyboard input.
>
> Owner files include `src/game/player-input.ts, src/game/player-input.test.ts, src/config/settings-defaults.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [core](core.md) (`ControlState` contract), [camera](camera.md) |
| Owner files | `src/config/bindings.ts`, `src/config/controls.ts`, `src/game/player-input.ts`, `src/game/player-input.test.ts`, `src/game/mode-navigation.test.tsx`, `src/input/**` (`input-manager.ts`, `types.ts`, `mapping/*` pure logic, `mapping/merge.test.ts`, `devices/*` DOM adapters), `src/input/devices/{touch-source,dom-sources.test}.ts` |

## Campaign controls

During the transition from Launch to flight, ignore mouse movement within four CSS pixels of the pad button release. Once the pointer leaves that area, apply normal canvas steering immediately. There is no timed lockout.

Select Mouse (default) or WASD on desktop before first Play or in Controls. In WASD mode ignore cursor movement, use W/S to pitch up/down and A/D to turn left/right relative to the horizon. Opposite keys cancel. Accept fresh presses only after launch. Clear held keys on blur, pause, retry and mode changes. Both modes retain optional wheel roll. Keep the cursor free. The visible angle slider and Launch button own launch. The Pause button opens Resume, Restart, Settings and Main menu. Keep native focus and dialog controls accessible. Leave other keys alone and never poll a gamepad. Ignore legacy mouse-disable preferences. Limit optional gyro to coarse-pointer mobile screens.

After launch move the pointer relative to the canvas centre. At default sensitivity 0.004 use 21% of the shorter side for full deflection and a radial neutral zone of 8% of that radius. Apply 12% cubic response and exponential smoothing at 32/s. Snap to neutral in the centre ring. Map cursor steering to the horizon even when banked. Clear input on exit, pause, blur, cancellation or retry. Touch and pen drag from anywhere on the open canvas after launch. Capture the first pointer only. Use full deflection at one eighth of the short side, clamped to 36–60 CSS px. Release, cancellation and lost capture zero the command. Ignore UI touches.

Offer Mouse wheel roll in desktop Controls, disabled by default. Scroll up to roll right, down to roll left. Scale by wheel travel, cap pending roll at 0.35 seconds and reverse immediately. Leave modified scrolling, menus and launch alone. Show directions in Controls and a reminder in the flight hint when enabled.

Campaign and practice use automatic full power. Ignore mouse buttons and legacy throttle modes. Block context menus on the canvas.

### Changelog

- 2026-12-20 — Implemented and tested the launch click movement threshold in `src/input/devices/mouse-source.ts` and `src/game/player-input.test.ts`.

- 2026-12-19 — Automatic power and canvas drag replace manual thrust. Owners include `src/ui/screens/{binding-table,controls-settings,controls-settings.test}.tsx`.

- 2026-12-18 — Implemented and tested horizon-relative steering and optional wheel roll. Owners include src/game/arc-mouse.test.ts, src/sim/arc-run.ts and src/game/app.ts.

- 2026-12-18 — Replaced desktop device bindings and pointer lock with mouse steering and two-button thrust.

## 1. Historical device reference
Turn every supported device (keyboard, optional pointer-lock mouse, gamepad, touch, optional gyro) into **one
device-independent `ControlState`** per sim tick (60 Hz). The sim never knows which device was used. Pure mapping
logic (dead zones, curves, clamping, throttle integration, invert, edge detection, merging) is separated from DOM
listeners so it is unit-tested in Node.

Stage 1 uses **direct rates** (stick/keys → pitch/yaw/roll commands). The mouse-aim / drag-to-steer autopilot
schemes from research §3.6 are deferred (see §6).

## 2. Behaviour

### 2.1 Pipeline
1. Each device adapter (`InputSource`) produces a `DeviceFrame` when sampled:
   `{ pitch, yaw, roll ∈ [-1,1] (already dead-zoned & curved), throttleRate ∈ [-1,1], throttleSet: number|null, throttleStep?: number (latched signed press count), launch: boolean (edge, already consumed), boost: boolean }`.
2. `InputManager.sample(dtS)` reads all enabled sources and calls the pure `mergeControls(frames, prevThrottle, settings, dtS)`.
3. The result is a frozen `ControlState`. It is sampled **once per sim tick**, never per render frame.

### 2.2 Merge rules (decision)
1. **Axes (pitch, yaw, roll): largest magnitude wins**, per axis, across all sources. Ties keep the earlier source
   in registration order. Rationale: stateless, deterministic, no "stuck" device; a resting touch stick (0) never
   masks a held key, and a held key never fights a stick (no summing → no overshoot beyond ±1).
2. Settings are applied **after** merging: `pitch *= invertY ? -1 : 1`; multiply each axis by its own sensitivity; then each
   axis is clamped to [-1, 1].
3. **Throttle** is state owned by the manager (starts at `initialThrottle` = 1, like `NEUTRAL_CONTROLS`):
   - If any source has `throttleSet ≠ null` (touch slider held) → throttle = that value (the last such source in
     registration order wins). Absolute beats rate.
   - Else in Steps, add 0.1 × signed press count. Track both gamepad triggers independently to avoid a phantom step on release.
   - Else in Hold, `throttle += clamp(Σ throttleRate, -1, 1) · throttleRatePerS · dt`.
   - Always clamped to [0, 1].
4. **Launch** is edge-triggered: true for exactly **one** sample per physical press, from any source. Holding the key
   does not repeat; key auto-repeat is ignored; a press+release between two samples still produces one launch.
   Implementation: DOM adapters latch presses in a `PressLatch` (consumed on read); polled devices (gamepad) use an
   `EdgeDetector` on the button level.
5. No manual boost action. The reserved simulation field stays false for all player devices.

### 2.3 Sign conventions
- `pitch +1` = nose up. Default (**invertY = false**): W / ArrowUp / stick pushed up / touch dragged up / mouse moved up
  → **nose up** (screen-up = up, casual and mobile friendly). `invertY = true` gives the flight-sim convention
  (push forward = nose down). invertY affects pitch only.
- `yaw +1` = turn right (D / ArrowRight / stick right). `roll +1` = roll right (E / right stick right).

### 2.4 Devices
| Device | Mapping | Notes |
|---|---|---|
| Keyboard | W/S or ↑/↓ pitch, A/D or ←/→ yaw, Q/E roll, R or Shift throttle up, F throttle down, Space launch, P pause | Digital ±1. Opposite keys cancel to 0. Bound keys `preventDefault` (no page scroll). All keys released on `blur`. **Ctrl is not bound** for throttle: Ctrl+W closes the browser tab and cannot be prevented. |
| Mouse (on for new players) | Relative motion moves a virtual stick (`pitch`/`yaw`) that recentres over time | `movementX/Y · mouseSensitivity`, clamped to unit disc, decays toward 0 at `mouseRecenterPerS`. Active over the flight canvas or while pointer lock is held. |
| Gamepad | Standard mapping: left stick X → yaw, left stick Y → pitch (up = nose up), right stick X → roll, RT (b7) throttle up, LT (b6) throttle down, A (b0) launch, Start (b9) pause | Radial dead zone on sticks, expo curve. Trigger dead zone. First connected standard pad only. |
| Touch | Custom on-screen zones in normalized viewport coords: **stick zone** (floating virtual stick: origin where the finger lands), **throttle slider** (absolute, top = 1, bottom = 0), **launch button** | Multi-touch via Pointer Events; each pointer is captured by the zone it started in. Drag vector / `touchStickRadiusPx` → stick, radial dead zone + expo. Finger lift → stick returns to 0, throttle holds. Exposes `getVisual()` so the UI can draw stick/knob/slider. |
| Gyro (optional, off by default) | `deviceorientation` beta/gamma relative to a calibrated neutral → pitch/yaw | `(angle − neutral) / gyroMaxTiltDeg`, dead zone, clamp. iOS needs `requestPermission()` on a user gesture. Portrait-oriented in Stage 1. |

### 2.5 Shaping (analog sources)
1. Radial dead zone (2D sticks): `m = |v|; m < dz → 0; else v̂ · (m − dz)/(1 − dz)`, magnitude clamped to 1.
2. Scalar dead zone (triggers, single axes): same formula on `|v|` keeping sign.
3. Expo curve: `out = (1 − e)·x + e·x³`, `e ∈ [0,1]` (0 = linear).

## 3. Parameters
Mirrored in `src/config/controls.ts`.

| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| `initialThrottle` | 1 | — | 0..1 | Throttle at start/reset |
| `throttleRatePerS` | 0.5 | 1/s | 0.1..2 | Full sweep 0→1 in 2 s from keys/triggers |
| `defaultSettings.invertY` | false | bool | — | Settings hook |
| `pitchSensitivity`, `yawSensitivity`, `rollSensitivity` | 1 | × | 0.25..3 | Settings hook; scales pitch/yaw/roll |
| `gamepad.stickDeadZone` | 0.15 | — | 0..0.5 | Radial |
| `gamepad.triggerDeadZone` | 0.05 | — | 0..0.5 | |
| `gamepad.expo` | 0.3 | — | 0..1 | |
| `touch.stickRadiusPx` | 60 | px | 30..120 | Drag distance for full deflection |
| `touch.stickDeadZone` | 0.1 | — | 0..0.5 | Radial |
| `touch.expo` | 0.2 | — | 0..1 | |
| `touch.zones.stick` | x 0–0.5, y 0.25–1 | viewport fraction | — | y measured from top |
| `touch.zones.throttle` | x 0.85–1, y 0.15–0.65 | viewport fraction | — | top = 1 |
| `mouse.enabled` | true | bool | — | Optional pointer-lock steering |
| `mouse.sensitivity` | 0.004 | 1/px | 0.001..0.02 | Stick units per px of movement |
| `mouse.recenterPerS` | 2 | 1/s | 0..10 | Exponential decay rate to centre |
| `gyro.enabled` | false | bool | — | |
| `gyro.maxTiltDeg` | 25 | deg | 10..45 | Tilt for full deflection |
| `gyro.deadZone` | 0.08 | — | 0..0.3 | |

## 4. Interfaces
- **Produces** `ControlState` (`src/core/contracts/control-state.ts`) — shape unchanged.
- `InputManager` (`src/input/input-manager.ts`): `constructor(sources?, opts?)`, `add(source)`, `remove(source)`,
  `sample(dtS): ControlState`, `setSettings(partial)`, `resetThrottle(value?)`, `dispose()`.
- Pure (Node-tested): `mergeControls`, `applyDeadZone`, `applyRadialDeadZone`, `applyExpo`, `integrateThrottle`,
  `mapKeyboard`, `mapGamepad`, `stickFromDrag`, `hitTestTouchZone`, `throttleFromSlider`, `stepMouseStick`, `mapGyro`,
  `PressLatch`, `EdgeDetector`.
- DOM adapters (each takes an `EventTarget` in its constructor, has `dispose()`): `KeyboardSource`, `MouseSource`,
  `TouchSource`, `GyroSource`; `GamepadSource` takes a `getGamepads` provider (polled).
- Consumers: `game/player-input.ts` wires sources on entering flight and applies settings, `game/app.ts` calls `sample(dt)` each sim tick and `resetThrottle()` on restart. UI reads `TouchSource.getVisual()` to draw touch controls.

## 5. Rendering / Assets
None in `input/`. Touch control visuals are drawn by `ui/` from `TouchSource.getVisual()`. The touch overlay element
must use `touch-action: none` (research: rendering-and-stack §gestures).

## 6. Out of scope (this stage)
Mouse-aim reticle + autopilot, camera-relative drag-to-steer, multiple gamepads, input recording/replay
(the `ControlState` stream is already replay-ready), mouse-wheel throttle, haptics.

## 7. Acceptance criteria
- [x] Dead zone: analog input inside the dead zone maps to 0; just outside it maps near 0; full deflection maps to ±1.
- [x] invertY flips pitch only; sensitivity scales axes; output axes always within [-1, 1].
- [x] Throttle ramps at `throttleRatePerS` and is clamped to [0, 1]; touch slider sets throttle absolutely.
- [x] Merge: largest magnitude per axis wins (keyboard vs touch); absolute throttle beats rate.
- [x] Launch is true exactly once per press (hold, auto-repeat, quick tap between samples).
- [x] Keyboard/touch DOM adapters work with a plain `EventTarget` and detach all listeners on `dispose()`.
- [ ] Playable with keyboard only and with touch only (needs game wiring; manual check).

## 8. Open questions
- Should Stage 2 switch desktop default to mouse-aim (research §3.6)? Needs the autopilot in `sim/`.
- Landscape gyro axis remapping (screen.orientation) — later.

## 9. Custom controls (implemented)
Each action has one primary key and one standard gamepad button. Bindings in action order:
pitchUp W/12, pitchDown S/13, yawLeft A/14, yawRight D/15, rollLeft Q/2, rollRight E/3,
throttleUp R/7, throttleDown F/6, launch Space/0, pause P/9. Arrow/Shift aliases apply only on default
primaries when unused elsewhere. Warn before transferring an alias and leave its owner's primary intact. Keep analog sticks and triggers. Direction buttons override sticks when
active. B and RB are free. Pause is a UI edge (Escape remains cancel/resume and flight pause fallback).
Mapping uses live settings, discards held input across context changes, ignores Ctrl/Meta/Alt shortcuts,
and never treats captured bindings as gameplay. Click the flight canvas for optional pointer lock, release lock
on pause or disable. Gyro is opt-in with permission from the toggle gesture and neutral on first reading.
Hold mode integrates as before. Steps change throttle by ±0.1 once per press, release to re-arm.
Resolve floating point residue within 1e-12 of either endpoint to exactly 0 or 1
after merging devices. Ten steps or 120 ticks at 60 Hz must cover the full range in either
direction. This prevents an empty throttle readout with an enabled launch button.
Touch absolute throttle wins either way. Invert Y affects pitch only.
- [x] Test custom keyboard, button, step and axis mapping, conflict handling and UI transitions.

## 10. Distance Run input and focus (implemented)
Direction and throttle remain independent through damage. Holding A cannot consume, reset
or lock the throttle command. Verify ordinary A input stays safe and reducing and raising
the throttle after a separate sustained high-speed turn still works in both modes in
`src/game/mode-navigation.test.tsx`.
Play in the workshop starts Distance Run. Use the visible Launch button on touch screens. The stick and throttle support simultaneous input.

When the angle range has focus, keep Arrow keys, Home, End, PageUp and PageDown for native
range adjustment, even when assigned to steering, launch or pause. Other bindings remain active.
When paused, Tab, Enter, NumpadEnter and Space keep their native dialog behaviour even if rebound to
pause. Escape still resumes. Outside the dialog, the player's pause binding works normally.

- [x] Tested the launch button, simultaneous stick and throttle,
      native range keys and pause shortcuts in `src/game/player-input.test.ts`.

## 11. Mode navigation (implemented)
A focused navigation button keeps native Tab, Space, Enter and NumpadEnter behaviour.
These keys must not launch the game or toggle pause while the player is selecting a menu option.
Keep existing bindings outside the buttons.

## Mobile control feedback

Touch keeps distinct simultaneous drag and throttle pointers. Use one eighth of the shorter viewport side for the stick radius, bounded between 36 px and the configured 60 px, match the visual travel, and release stale touches on lost capture. Overlay buttons must never steer.

## Changelog
- 2026-12-13 — Scaled stick travel to the shorter screen dimension, bounded the displayed knob and tested lost capture during simultaneous drags.
- 2026-12-12 — Verified that ordinary A steering stays within budget and both throttle modes work after a separate sustained overload.
- 2026-12-12 — Fixed residual throttle at zero and full power. Tested hold and steps with A held through damage, pause and resumption.
- 2026-12-12 — Reserved button navigation keys for the mode controls and pause dialog.
- 2026-12-12 — implemented action maps, step latches and device activation scoped to flight. Fixed steps use ten percentage points per press.
- 2026-12-12 — specified ten live actions, optional mouse/gyro, independent axes and throttle modes.
- 2026-12-09 — created (draft)
- 2026-12-09 — implemented: pure mapping + merge, InputManager, Keyboard/Gamepad/Touch/Mouse/Gyro sources; 58 tests.
  DOM adapters are tested against a plain Node `EventTarget` (no jsdom needed). `ControlState` shape unchanged.

- 2026-12-18 — Implemented desktop steering selection. Verified WASD steering, opposed inputs, pad gating, blur, pause, thrust and roll in player-input.test.ts. Owners include src/input/devices/{keyboard,mouse}-source.ts and src/config/controls.ts.

## Chapter 2

The [Drone Campaign](desert-front.md) uses the same device selection, sensitivities, steering, roll, launch, pause and view controls. With the MQ-9 airborne, a primary mouse click on the playfield or a tap on Release detaches the payload once. HUD actions and touch steering must never trigger release. Implemented in `src/game/player-input.ts` and `src/ui/hud/career-hud.tsx`. Verified both input paths locally.
