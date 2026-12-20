# HUD (in-flight heads-up display)

> [Campaign playability](campaign-playability.md) supersedes earlier touch and thrust sections. Keep fuel, launch angle guidance, Launch and steering text. Remove the throttle meter, speed hold and touch graphics.

> 2026-12-18 · Implemented the desktop neutral ring in src/ui/hud/hud.tsx with a diameter matching the configured mouse dead zone. When enabled, wheel roll appears in the steering hint in src/ui/hud/career-hud.tsx.

> **Campaign HUD** · The [current campaign](campaign-flight.md) shows the active objective, overload effects and [defence cues](base-defence.md) on defended missions. The HUD has no incoming raids or launcher health.
>
> Owner files include `src/ui/hud/{target-marker,career-hud}.tsx`, `src/ui/hud/format.ts`, `src/ui/hud/hud.css` and `src/ui/app-shell/app-shell.test.tsx`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [settings](settings.md), [architecture](architecture.md) |
| Owner files | `src/config/progression.ts`, `src/config/arc-run.ts`, `src/ui/hud/**` including `career-hud.tsx`, `format.ts`, `format.test.ts`, `hud-config.ts`, `hud.tsx`, `hud.test.tsx` and `hud.css`, `src/ui/app-shell/types.ts`, `src/ui/app-shell/app-shell.tsx`, `src/ui/app-shell/app-shell.test.tsx`, `src/game/stores/hud-store.ts`, `src/game/stores/hud-store.test.ts`, `src/game/mode-navigation.test.tsx`, `src/config/game.ts`, `src/game/app.ts`, `src/config/career.ts` (Structure limit), `src/ui/hud/target-marker.{tsx,css,test.tsx}`, `src/render/camera/{course-marker,course-marker.test}.ts`, `src/sim/world/{course-roads,target-course}.ts`, `src/ui/hud/{flight-options.tsx,flight-options.css,flight-options.test.tsx}` |

## 1. Purpose
Shows the pilot the minimum flight information — speed, altitude, fuel, g-load, flight phase/status —
over the 3D view, cheaply and readably on phones. Built only from ui-kit components.

## 2. Behaviour
### Ring cash

The optional `CareerView.ringBonus` signal is the cumulative ring cash included in Earned. Show a compact gold hoop and the gain (+$10 per pickup) for 0.9 seconds at the earnings readout on increases only. Keep the cue outside the live total, beside it in landscape and below it on phones. Restart the cue on another pickup. Preserve the existing layout, inputs and hints. With reduced motion keep a static cue for the same duration. No cue on mount, reset, practice, sandbox or missing data.
### Arcade defence encounters

Only the objectives listed in [base defence](base-defence.md) show the arcade defence hint above Launch. Use the simulation's safe bands below 250 m or above 1,800 m above ground, converted to the active units. Endpoints are inside the scan band. During the scan, warn that a missile is scanning and repeat both bands. During incoming, replace them with an urgent instruction to steer hard and hold one direction. Keep the cue above the bottom readouts, clear of the steering centre, with no pointer capture or flashing. Keep scan clearance in the coach. Replace the incoming alert with a green check and “Missile evaded” status at the same position for 1.5 seconds of flight time on a successful dodge. Pause freezes the timer. The recorded evasion remains final. Hide the warning when paused or crashed.

On a defence loss show a compact retry hint explaining the hard turn and safe bands, including at Iron Gate where base integrity normally takes priority. Keep final shield and amber zone messaging separate. The final shield alert takes priority over passive clearance or evasion feedback.

Owner files include `src/ui/hud/{career-hud.tsx,hud.tsx,hud.css}`, `src/ui/screens/{flight-guidance.ts,garage.tsx}` and `src/ui/app-shell/{types.ts,app-shell.test.tsx}`.

### General flight
Use the [remaining course IDs](target-course.md) for the Distance Run marker.
For road traffic project the current elevation as well as the moving map position.
On a clear, discard the old projection. With no targets left hide the picker and pin.
When retrying after a clear, publish the new run's prelaunch HUD immediately
so the prior impact state cannot suppress the next marker until the next HUD tick.

1. The HUD reads the `hudStore` signals; the game writes them at most `HUD_PUBLISH_HZ` (20) times per second
   via `createHudPublisher(store).maybePublish(nowMs, snapshot)`. All fields of one snapshot are set in one `batch()`.
2. Each readout is its own small component that subscribes to only its signal(s) → a change re-renders one readout.
3. **Units** (from settings `units`): metric → speed **km/h**, altitude **m**; imperial → speed **mph**, altitude **ft**.
   Values are rounded to integers; g-load shows 1 decimal + unit `G`; fuel shows integer percent.
   Non-finite input renders `—`.
4. **Fuel gauge** tone: `danger` when fuel ≤ `CRITICAL_FUEL_FRACTION`, `warning` when ≤ `LOW_FUEL_FRACTION`, else normal.
5. **G-load** tone `warning` when |g| ≥ `HIGH_G_WARNING`.
6. **Status line**: phase label (`PHASE_LABELS[phase]`, unknown phase → upper-cased raw id); if fuel is low
   the status shows `LOW FUEL` / `FUEL CRITICAL` (tone) instead of nothing. Status uses `aria-live="polite"`.
7. FPS readout visible only when settings `showFps` is true. Count every rendered frame
   between HUD samples, even when the publisher skips building a snapshot. Divide that count
   by actual elapsed time over at least 500 ms. Include slow frames beyond the simulation
   time cap. Start a fresh window on visibility changes and ignore forced HUD updates.
8. A pause `IconButton` (top-right) calls `onPause`.
9. **Touch-controls slot**: `controlsSlot` prop rendered in a full-screen layer (`--z-controls`) owned by the input module.
   HUD root is `pointer-events: none`; only its buttons and the slot re-enable pointer events.
10. Layout respects safe-area insets; landscape-first (readouts left/right edges, gauges bottom corners).

## 3. Parameters
| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| `HUD_PUBLISH_HZ` | 20 | Hz | 5–60 | `src/game/stores/hud-store.ts` |
| `LOW_FUEL_FRACTION` | 0.2 | fraction | 0–1 | `src/ui/hud/hud-config.ts` |
| `CRITICAL_FUEL_FRACTION` | 0.05 | fraction | 0–1 | |
| `HIGH_G_WARNING` | 9 | g | 1–30 | revisit with flight-model max g |
| `MPS_TO_KMH` | 3.6 | — | — | physical constant |
| `MPS_TO_MPH` | 2.2369363 | — | — | physical constant |
| `M_TO_FT` | 3.2808399 | — | — | physical constant |

## 4. Interfaces
- `hudStore` (`src/game/stores`): signals `speedMps`, `altitudeM`, `fuelFraction` (0..1), `throttle` (0..1),
  `gLoad`, `phase` (string id), `fps`; methods `publish(partial)`, `reset()`.
- UI side type `HudView` (`src/ui/hud/types.ts`) — read-only signals with the same names; `hudStore` satisfies it.
- `<Hud hud units showFps onPause controlsSlot />`.
- Pure helpers (`src/ui/hud/format.ts`): `formatSpeed(mps, units)`, `formatAltitude(m, units)`, `formatGLoad(g)`,
  `formatPercent(fraction)` → `{ value: string, unit: string }`; `fuelTone(fraction)`.
- Known phase ids (labels): `prelaunch` READY · `launch` LAUNCH · `boost` BOOST · `cruise` CRUISE · `coast` COAST (no fuel) · `crashed` IMPACT.

## 5. Rendering / Assets
DOM only (StatReadout, Gauge, IconButton). No canvas, no images.

## 6. Out of scope (this stage)
Artificial horizon / pitch ladder, target markers, radar warning, minimap.

## 7. Acceptance criteria
- [x] Metric shows km/h and m; imperial shows mph and ft (unit test + component test).
- [x] Changing a hud signal updates the displayed value.
- [x] Fuel gauge turns warning/danger at the thresholds; LOW FUEL status shown.
- [x] FPS readout hidden unless `showFps`.
- [x] Publisher publishes at most 20×/s.

## 8. Career mode (implemented)
`CareerView` provides read-only career, distance, earned, persistent and angle signals, plus setAngle,
launch and buy actions. Show the furthest distance and earnings for this run in a live readout.
Display distance as whole metres in metric and whole feet in imperial using the altitude conversion
factor. Group thousands with commas. Reuse this format for the [results and garage](screens.md).
The economy always pays per whole metre, independent of display units. Retain the signed dollar
amount for both settings.
Before launch (`prelaunch` in flight), show an angle slider 0–85° above the horizon, 1° steps, starting
at 20°, and a Launch button. Use the [mouse and touch controls](controls.md#campaign-controls) and show a short steering reminder in flight. Stop pointer presses at the launch panel so they do not also
activate touch flight controls. Remove the panel during pause, in flight after launch, and on results.
Show the current arcade G reading and
Structure limit. The [career](career.md) starts at 7 G and the second upgrade covers the full
9 G arcade scale. Show OVER LIMIT only when the displayed tenth exceeds the current limit.
Equality, including 7.0 / 7 G and 9.0 / 9 G, has a normal tone. Reserve space below the top bar for side
readouts on narrow devices, and isolate the Pause button from steering.
After sustained overload, replace the phase text with one compact warning describing the effect.
Controls ranges 0, 1–13, 14–27 and 28–40 show “THRUST REDUCED”, “STEERING DAMAGED”, “STEERING DAMAGED” and “GLIDE DAMAGED”
respectively. Continue showing the live fuel gauge during
the `damaged` phase. Damage does not imply loss of power or controls.
Use “IMPACT” when the run reaches `crashed`. Suppress the secondary fuel message for those two
Distance Run phases, keeping the primary status visible within two lines on phones.

- [x] Verified angle updates, Launch, pad touch isolation, live earnings and panel removal across phases in `app-shell.test.tsx`.

Keep km/h or mph and show m/s as a second value in both modes. In Distance Run add
the game Mach fraction to two decimals, a pre-crossing warning from Mach 0.85 without
the first Structure upgrade. Do not round a subsonic reading up to Mach 1.00. Distinguish
Mach loss in results. Use controlStage for temporary damage labels at levels 1, 14 and 28.

## 9. Pad navigation (implemented)
Show a labelled **Main menu** button with a back arrow at the top left on both pads.
Only show it on the active flight screen during prelaunch. Stop pointer presses before they reach
touch steering. Retain Pause and the distance readout. Keep the button reachable on phone screens
with a minimum height of 44 CSS pixels. Hide it after takeoff and behind menus and dialogs.

In Distance Run prelaunch, show a launch angle suggestion and allow Launch at every angle.

- [x] Test live unit changes, rounding and grouping for the Distance Run HUD.
- [x] Show the lost part by Controls level, keep controls live, then show impact.

## 10. Distance Run practice (implemented)

In [Sandbox](play-modes.md), `src/ui/hud/career-hud.tsx` displays **Sandbox** in place of the Practice label.

For a practice attempt, keep the live distance in the selected units and replace the signed
earnings with **Practice** from the pad through impact. Read `runPractice` for that attempt.
When Unlimited fuel is active, show a full meter named **Unlimited fuel** with the value ∞.
Suppress low-fuel warnings even during a stale HUD sample.
With Test upgrades alone, keep the normal percentage and low-fuel warnings. Use the same
gauge and readout positions on phones. Returning to a paid run restores the regular readouts.

- [x] Verify practice distance, units and fuel indicators separately and together.
- [x] Verify the normal HUD returns when both options are off.

## 11. Flight options and touch feedback

Both modes expose [flight options](flight-presentation.md) beside Pause. Optional speed and altitude dials use existing units and keep the alerts. Touch shows the drag reminder. Keep the canvas clear for steering.

## Changelog

- Verified that the evasion banner clears after 1.5 seconds of flight time, excluding pause.

- Implemented and tested the missile scan warning and green evasion status across all seven defended objectives.

- 2026-12-19 — Documented current defence cues and Sandbox labels. Removed obsolete raid and daily indicators from the active contract.

- Show the same preflight, scan and incoming cues for both airfield hangars.

- 2026-12-19 — Verified the ring reward beside the total at 1160 × 680 and 821 × 462 and below it at 390 × 844 and 320 × 568 in Chrome.

- 2026-12-18 — Specified the ring pickup cue in `src/ui/hud/career-hud.tsx` and `src/ui/hud/hud.css`, covered by `src/ui/app-shell/app-shell.test.tsx`.

- 2026-12-18 — Specified launch, scan, dodge and retry guidance for the two arcade defence encounters.
- 2026-12-19 — Show sandbox status or the daily objective instead of practice income.
- 2026-12-19 — Replace touch graphics with steering text and remove manual power feedback.

- Added the red raid marker, offscreen direction, approach warning and periodic fuel hint. Owners include `src/game/fuel-coach.ts`, `src/ui/hud/{hud,career-hud,target-marker}.tsx`, `src/ui/hud/target-marker.css`, `src/game/finale.test.ts` and `src/ui/app-shell/app-shell.test.tsx`.

- 2026-12-13 — Added View, cockpit gauges, a mobile stick hint, bounded travel and numeric throttle feedback. Checked narrow-screen clearance.
- 2026-12-13 — Tested marker position and range as traffic changes elevation on the way to the gate.
- 2026-12-13 — Fixed a stale Impact reading on Retry. Checked the new run's
  speed, phase and selected marker before the next automatic HUD refresh.
- 2026-12-13 — Cycle through remaining course IDs only and hide the marker on completion.
- 2026-12-13 — Updated practice HUD coverage for custom upgrade levels with finite and unlimited fuel.
- 2026-12-13 — Added the [course indicator](target-course.md). Tested projection, manual selection, units and visibility through impact.
- 2026-12-13 — Specified [Distance Run indicators](target-course.md) with a projected
  marker, edge arrow, live metric or imperial range, manual cycling and reward preview.
  Hide them during impact and in Play.
- 2026-12-12 — Implemented the practice readout and accessible unlimited fuel gauge. All 26 HUD tests passed.
- 2026-12-12 — Specified the in-flight practice and unlimited fuel indicators.
- 2026-12-12 — Verified the hint after tip loss, fin loss, fuel depletion and impact in the app shell.
- 2026-12-12 — Limit the speed hold prompt to states in which the player can use it.
- 2026-12-12 — Secondary speed units, Mach warning and both Structure benefits.
- 2026-12-12 — Matched the overload warning to the visible tenth. Tested the new
  7 G start, an above-limit reading and the 9 G maximum with Structure owned.
- 2026-12-12 — Counted actual frames over elapsed time. Verified uneven frame intervals, a stall after 200 FPS and tab visibility changes.
- 2026-12-12 — Implemented and tested `lossLabel` in `format.ts` and the damage status in `hud.tsx`.
- 2026-12-12 — Specified part loss messages instead of a forced coast on damage.
- 2026-12-12 — Implemented and tested unit-aware career distances, overload coasting and compact impact status.
- 2026-12-12 — Specified a compact coast status after exceeding the Structure limit.
- 2026-12-12 — Specified shared distance formatting for the HUD, results and personal best.
- 2026-12-12 — Implemented and tested disabled launch and the zero-power prompt.
- 2026-12-12 — Added a Main menu button to both pads. Verified the 44 px control on the narrow browser preview.
- 2026-12-12 — Added the current load, Structure limit and excess warning in Distance Run only.
- 2026-12-12 — Implemented a compact run readout and prelaunch controls with a live keyboard hint and touch separation. At heights ≤410 CSS px, hide side readouts on the pad to leave room for the angle slider.
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-09 — added `TouchControls` visual layer (`src/ui/hud/touch-controls.tsx`, tested): throttle track with fill, launch zone before launch, floating stick base/knob; pointer-events none, aria-hidden. Zones from `CONTROLS_CONFIG.touch.zones`.
