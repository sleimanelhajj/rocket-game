# Screens & App Shell

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [hud](hud.md), [settings](settings.md) |
| Owner files | `src/ui/screens/` (including `binding-table.tsx`, `controls-settings.tsx`, `settings-screen.tsx`, `pause-menu.tsx`, `screens.css`, `controls-settings.test.tsx`, `screens.test.tsx`), `src/ui/app-shell/**`, `src/game/stores/ui-state.ts` |

## 1. Purpose
The menus around a flight (main menu, pause, crash, settings) and the root overlay (`AppShell`) that shows the
right one based on the `uiState` store. All screens are compositions of ui-kit components.

## 2. Behaviour
1. `uiState.screen` ∈ `menu` · `flight` · `paused` · `crashed` · `settings`. Initial: `menu`.
2. Transitions (pure function `transition(state, action)`; invalid actions are ignored → same state):

| From | Action | To | Side info |
|---|---|---|---|
| menu | `play` | flight | `runId` +1 |
| flight | `pause` | paused | |
| paused | `resume` | flight | |
| paused / crashed | `restart` | flight | `runId` +1 |
| flight | `crash(cause)` | crashed | `crashCause` set |
| menu / paused | `openSettings` | settings | `settingsReturn` = previous |
| settings | `closeSettings` | `settingsReturn` | |
| paused / crashed / settings | `toMenu` | menu | |

3. The game reacts to `runId` changes (start/reset a run) and to `screen` (`flight` = sim running; anything else = sim paused).
4. **AppShell** renders the HUD whenever screen ∈ {flight, paused, crashed} (and settings opened from pause),
   plus the screen overlay for non-flight screens. It imports theme CSS once.
5. **MainMenu**: game title, `PLAY` (primary, lg, autofocus) and `SETTINGS` (secondary).
6. **PauseMenu**: a `Modal` titled `PAUSED` — `RESUME` (primary, autofocus), `RESTART`, `SETTINGS`, `MAIN MENU` (ghost).
   Esc / close → resume.
7. **CrashScreen**: title by cause (`terrain` → GROUND IMPACT, `water` → WATER IMPACT, `fuel` → OUT OF FUEL,
   `bounds` → LEFT THE AREA, other → MISSION FAILED), short description, `RESTART` (primary, autofocus), `MAIN MENU`.
8. **SettingsScreen**: Panel with sections *Graphics* (quality segmented), *Controls* (see §8), *Display* (units segmented, show FPS toggle), *Audio* (master volume slider `%`);
   `BACK` and `RESET DEFAULTS` buttons. Each change calls `onChange(patch)` immediately (live apply).
9. All screens: landscape-first, scrollable if taller than viewport, safe-area padded.

## 3. Parameters
None beyond ui-kit tokens and settings limits.

## 4. Interfaces
- `src/game/stores`: `createUiStateStore()` → `{ screen, crashCause, runId, settingsReturn, dispatch(action), play(), pause(), resume(), restart(), crash(cause), openSettings(), closeSettings(), toMenu() }`; `transition()`; type `UiAction`.
- `src/ui/app-shell`: `AppShell` props `{ ui: UiStateView, actions: UiActions, hud: HudView, settings: SettingsView, controlsSlot? }`;
  `mountAppShell(container, props)` → unmount fn. `UiStore` satisfies both `UiStateView` and `UiActions`.

## 5. Rendering / Assets
DOM overlay above the canvas (`--z-screen`, modals `--z-modal`).

## 6. Out of scope (this stage)
Missile select, briefing, results/rewards, upgrade shop, loading screen.

## 7. Acceptance criteria
- [x] Transition table enforced (unit tests), invalid actions ignored.
- [x] AppShell shows MainMenu for `menu`, HUD for `flight`, Pause modal for `paused`, CrashScreen with cause for `crashed`.
- [x] Settings opened from pause returns to pause; from menu returns to menu.
- [x] Buttons on each screen call the matching action.

## 8. Controls (implemented)
Settings groups the ten controls.md §9 actions in keyboard/gamepad rows, with live readable labels.
Click to capture a key or newly pressed button, Escape or Cancel aborts. Ignore held buttons until released.
Invalid codes never save. On conflict identify the owner, offer explicit Swap or Cancel. Reset either
action (both devices, swapping displaced defaults) or all bindings. Include invert, pitch/yaw/roll sliders,
mouse enable + sensitivity, gyro toggle with permission feedback, throttle Hold/Steps. Pause menu shows
live bindings for both devices. Keep accessible labels, keyboard focus and narrow phone layouts usable.
Use the existing modal to capture, with immediate saving only when the input is valid and unclaimed.
Keep Cancel available on touch, return focus on dismissal and show the displaced action and old binding
before any swap. For gamepads read the first connected standard pad each animation frame while capturing.
Offer a Controls shortcut and a Back button in the sticky settings header. Show the current keyboard
and standard gamepad hints in an accessible table under pause actions. Request gyro permission directly
from the toggle gesture. Denial leaves tilt off and displays a warning. Adjust the grid below 480 CSS px.
SettingsView supplies the optional `requestGyro(): Promise<boolean>` callback. Show a warning for a
missing gamepad API or denied access, and keep Cancel available. The pause table includes keyboard
aliases that are still available after remapping. Custom assignments use the accent colour in Settings.
The sticky header covers the upper padding so the previous section cannot show above it. The Controls shortcut leaves space for the complete sticky header plus a 16 px gutter. Taking an active
secondary alias requires confirmation (Move). Its owner retains the primary, which is never silently replaced.

- [x] Tested key and button capture, Escape, Tab, Ctrl rejection, conflicts, individual and global resets,
      held buttons, unavailable or blocked gamepads, steering controls, gyro grant/denial, section navigation
      and live pause hints in jsdom.
- [x] Browser checked keyboard swap, persistence after reload, pause table, reset, Escape, narrow and wide layouts. Unit tested alias transfer.
- [ ] Verify physical controller and phone tilt input on hardware.

## Changelog
- 2026-12-12 — added secondary-alias confirmation and clearance for the sticky header on phones.
- 2026-12-12 — Implemented a responsive bindings table, capture and swap dialogs, steering options,
  sticky navigation, and a live read-only controls table on pause.
- 2026-12-12 — specified control capture, settings and live pause hints.
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-11 — graphics presets now Low/Medium/High/Ultra with per-option overrides (SettingsScreen uses the `GraphicsSettings` section: preset + toggles + option rows); see [graphics-settings](graphics-settings.md)
