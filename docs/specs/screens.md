# Screens & App Shell

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [hud](hud.md), [settings](settings.md) |
| Owner files | `src/ui/screens/` (including `main-menu.tsx`, `garage.tsx`, `garage.css`, `binding-table.tsx`, `controls-settings.tsx`, `settings-screen.tsx`, `pause-menu.tsx`, `screens.css`, `controls-settings.test.tsx`, `screens.test.tsx`), `src/ui/hud/format.ts` (shared loss label), `src/ui/app-shell/**` including `app-shell.tsx` and `app-shell.test.tsx`, `src/game/stores/ui-state.ts`, `src/game/stores/ui-state.test.ts`, `src/game/mode-navigation.test.tsx`, `src/config/career.ts` (upgrade prices and limits) |

## 1. Purpose
The menus around a flight (main menu, pause, crash, settings) and the root overlay (`AppShell`) that shows the
right one based on the `uiState` store. All screens are compositions of ui-kit components.

## 2. Behaviour
1. `uiState.screen` ∈ `menu` · `garage` · `flight` · `paused` · `crashed` · `settings`. Initial: `menu`.
2. Transitions (pure function `transition(state, action)`; invalid actions are ignored → same state):

| From | Action | To | Side info |
|---|---|---|---|
| menu | `play` | flight | Original sandbox, `runId` +1 |
| menu | `openGarage` | garage | Set `distanceMode` |
| garage | `play` | flight | Distance Run, `runId` +1 |
| flight | `pause` | paused | |
| paused | `resume` | flight | |
| paused / crashed | `restart` | flight | `runId` +1 |
| flight | `crash(cause)` | crashed | `crashCause` set |
| menu / paused | `openSettings` | settings | `settingsReturn` = previous |
| settings | `closeSettings` | `settingsReturn` | |
| garage / paused / crashed / settings | `toMenu` | menu | Clear `distanceMode` |

3. The game reacts to `runId` changes (start/reset a run) and to `screen` (`flight` = sim running; anything else = sim paused).
4. **AppShell** renders the HUD whenever screen ∈ {flight, paused, crashed} (and settings opened from pause),
   plus the screen overlay for non-flight screens. Distance Run results replace the HUD (§9). It imports theme CSS once.
5. **MainMenu** displays Tactical Missile Launcher as the heading, `PLAY` (primary, lg, autofocus), optional `DISTANCE RUN` and `SETTINGS` (secondary).
6. **PauseMenu**: a `Modal` titled `PAUSED` — `RESUME` (primary, autofocus), optional switch to the other mode (§10), `RESTART`, `SETTINGS`, `MAIN MENU` (ghost).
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
Vehicle selection, briefing and loading screen.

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

## 9. Distance Run garage and results (implemented)
Display the nearest purchase and its remaining cost beside Upgrades with a progress bar.
When the balance covers at least one item, show how many upgrades are ready. Show
completion when all tracks are full. Refresh immediately on purchases and reset.

In the garage header offer Reset when cash or upgrades exist. Open an inline confirmation
that explains what will change and offers Cancel (initial focus, also Escape) and Reset.
Remove play and purchase actions during confirmation. After reset, offer Undo reset in the
same place until the next Play. Never offer reset on the results screen.
When career support is present, add Distance Run to the original main menu. Play continues to use the sandbox.
Opening the garage sets distance mode, preserved on pause, settings, retry and results. Returning to
the main menu clears it. Only distance runs use the shop on results. The translucent upgrade panel sits beside the 3D view,
leaving 56% of the width clear on desktop. At widths ≤940 px or heights ≤620 px use compact spacing.
In portrait at widths ≤760 CSS px, it becomes a scrollable
bottom sheet up to 62% of the viewport height. Keep the main action within reach while scrolling.
With the normal save active on a 319 × 780 portrait viewport, keep all five initial upgrade rows
fully visible above the footer. Use 4 px vertical row padding on phones, retaining 44 px tap targets.
Allow scroll for smaller screens, warnings or results.
The garage shows Distance Run, Main menu and Play. Results show last distance and earnings, Retry (restart)
and Main menu. Hide the flight HUD on results. Both versions show cash, best distance, income per metre,
and a visible warning if progress cannot persist. Display distances in the selected units, retaining
the per-metre rate used by the economy.

The five tracks use [career](career.md) prices. Show their current level, the benefit of the next level
and a disabled price when funds are insufficient. Maximum level shows Max. Use the same shop on both
screens and report successful upgrades accessibly. Fuel capacity progresses 1×, 2×, 3×, 4×.
Propulsion pace progresses 1×, 1.2×, 1.45×, 1.75×. Controls add pitch stability, steering stability,
then level glide. The shop names the first pair, second pair and wing and states their benefits.
Preview purchases in the garage or on the next pad if bought on the results screen.
Structure is a single $12,275 purchase for the full game limit. Show one level bar, a
“7 G → 9 G · One-time” benefit and the complete price even at 319 CSS px. Once purchased,
show “9 G” and disable the Max button. Use the same row on results and in the garage.
Display “Structure limit” after a damaged flight ends. Income progresses $1, $2, $3, $5 per metre.

- [x] Verified live balances, disabled and maximum purchases, Structure limits, storage warning, Play, Retry and return to menu in `app-shell.test.tsx`.

## 10. Switching modes (implemented)
Before launch in either mode, Main menu returns directly to the existing Play and Distance Run choices.
Use the pause and quit actions in one batch so an intermediate pause dialog never opens.
After takeoff, keep the flight area clear of immediate exits. In Pause, put a shortcut just below Resume.
**Switch to Distance Run** opens the garage from sandbox. **Switch to sandbox** starts a fresh sandbox
on the pad from Distance Run. Use the existing quit action before opening the other mode in one batch.
This banks earned cash once, keeps purchases, releases flight controls and avoids a flash of the main menu.
Keep Restart, Settings and Main menu. Hide the shortcut when Distance Run is unavailable.

## 11. Post-animation Distance Run results (implemented)
Show the results only when the game transitions to `crashed` after the end animation.
Keep the scene of the final impact behind the panel. Show
“Structure limit” on overload, otherwise “Flight complete”. Pin a non-interactive summary at the
top of the panel above the scrollable shop. Label the two primary values “Distance” and “Earned (USD)”.
On overload, put “Tip lost”, “Fin lost” or “Wing lost” beside the heading per [HUD §8](hud.md).
Keep the loss for the finished run unchanged as upgrades are purchased. Announce it with the result.
Show a plus sign and dollar amount for this run independently of the spendable cash balance.
Distance and Best both follow the [HUD](hud.md) setting. Preserve the shop, Retry and Main menu.
No timed exit or automatic retry. Move focus to the summary on arrival, never Retry. Prevent
Space and Enter key repeats from activating result controls, while allowing deliberate keyboard,
pointer and touch actions. Buying an upgrade leaves the summary intact.

- [x] Test the arrival transition, units, balances after a purchase, focus and repeated keys.
- [x] Verify the recorded loss survives Controls purchases and clears for a fresh run.

## Changelog
- 2026-12-12 — Added the one-time Structure benefit and room for the full price. Tested
  insufficient cash, exact price, single-level ownership and the disabled Max button in both shops.
- 2026-12-12 — Added purchase goals, affordability feedback and the garage reset confirmation.
  Verified the 319×780 and 1280×720 layouts. Covered Cancel, Escape, reset, undo and results.
- 2026-12-12 — Implemented a stable loss label in `garage.tsx` and `garage.css`.
  Tested all levels, purchases and retry in `app-shell.test.tsx`.
- 2026-12-12 — Specified the lost part in the Distance Run summary.
- 2026-12-12 — Implemented a fixed summary above the shop in `garage.tsx` and `garage.css`, with
  unit preferences passed by `app-shell.tsx`. Covered deliberate retry, held keys and unit changes in `app-shell.test.tsx`.
- 2026-12-12 — Specified persistent run results, USD labels and protection against held keys.
- 2026-12-12 — Implemented and tested named visual unlocks and benefits in the Distance Run shop.
- 2026-12-12 — Added direct returns from both pads and Pause shortcuts. Verified both directions
  in the browser and in `src/game/mode-navigation.test.tsx`, including a partial payout on switching.
- 2026-12-12 — Show the full title from [game overview](game-overview.md), sized to fit narrow screens.
- 2026-12-12 — Reduced phone row padding to fit all five initial upgrades above the action bar.
- 2026-12-12 — Implemented the Distance Run garage and results, with a shared responsive shop, career actions and accessible purchase feedback. The original menu retains Play and Settings.
- 2026-12-12 — added secondary-alias confirmation and clearance for the sticky header on phones.
- 2026-12-12 — Implemented a responsive bindings table, capture and swap dialogs, steering options,
  sticky navigation, and a live read-only controls table on pause.
- 2026-12-12 — specified control capture, settings and live pause hints.
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-11 — graphics presets now Low/Medium/High/Ultra with per-option overrides (SettingsScreen uses the `GraphicsSettings` section: preset + toggles + option rows); see [graphics-settings](graphics-settings.md)
