# HUD (in-flight heads-up display)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [settings](settings.md), [architecture](architecture.md) |
| Owner files | `src/ui/hud/**`, `src/game/stores/hud-store.ts` |

## 1. Purpose
Shows the pilot the minimum flight information — speed, altitude, fuel, throttle, g-load, flight phase/status —
over the 3D view, cheaply and readably on phones. Built only from ui-kit components.

## 2. Behaviour
1. The HUD reads the `hudStore` signals; the game writes them at most `HUD_PUBLISH_HZ` (20) times per second
   via `createHudPublisher(store).maybePublish(nowMs, snapshot)`. All fields of one snapshot are set in one `batch()`.
2. Each readout is its own small component that subscribes to only its signal(s) → a change re-renders one readout.
3. **Units** (from settings `units`): metric → speed **km/h**, altitude **m**; imperial → speed **mph**, altitude **ft**.
   Values are rounded to integers; g-load shows 1 decimal + unit `G`; fuel/throttle show integer percent.
   Non-finite input renders `—`.
4. **Fuel gauge** tone: `danger` when fuel ≤ `CRITICAL_FUEL_FRACTION`, `warning` when ≤ `LOW_FUEL_FRACTION`, else normal.
5. **G-load** tone `warning` when |g| ≥ `HIGH_G_WARNING`.
6. **Status line**: phase label (`PHASE_LABELS[phase]`, unknown phase → upper-cased raw id); if fuel is low
   the status shows `LOW FUEL` / `FUEL CRITICAL` (tone) instead of nothing. Status uses `aria-live="polite"`.
7. FPS readout visible only when settings `showFps` is true.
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

## Changelog
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-09 — added `TouchControls` visual layer (`src/ui/hud/touch-controls.tsx`, tested): throttle track with fill, launch zone before launch, floating stick base/knob; pointer-events none, aria-hidden. Zones from `CONTROLS_CONFIG.touch.zones`.
