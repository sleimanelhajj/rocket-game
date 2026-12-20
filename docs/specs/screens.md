# Screens & App Shell

> 2026-12-18 — The [campaign controls](controls.md#campaign-controls) supersede historical binding and key hints below. Use a mouse or touch guide on Pause and in Settings.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [hud](hud.md), [settings](settings.md) |
| Owner files | `src/ui/hud/{career-hud,hud,target-marker}.tsx`, `src/ui/hud/{hud,target-marker}.css`, `src/ui/hud/target-marker.test.tsx`, `src/ui/screens/` (including `main-menu.tsx`, `garage.tsx` and `garage.css` for the workshop and results, `binding-table.tsx`, `controls-settings.tsx`, `settings-screen.tsx`, `graphics-settings.tsx`, `pause-menu.tsx`, `screens.css`, `controls-settings.test.tsx`, `screens.test.tsx`), `src/ui/hud/format.ts` (shared loss label), `src/ui/app-shell/**` including `types.ts` (career, replay and practice controls), `app-shell.tsx` and `app-shell.test.tsx`, `src/game/stores/ui-state.ts`, `src/game/stores/ui-state.test.ts`, `src/game/mode-navigation.test.tsx`, `src/config/career.ts` (upgrade prices and limits), `src/config/progression.ts` (upgrade benefits), `src/ui/screens/{target-list,play-modes}.{tsx,css}`, `src/game/distance-goals.test.tsx`, `src/ui/course-view.fixture.ts`, `src/ui/hud/hud.test.tsx`, `src/ui/hud/flight-options.tsx` |

## 1. Purpose
[Flight options and replay](flight-presentation.md) are available in Distance Run. Replay keeps the game in `crashed` and temporarily hides the result and live HUD.

The menus around a flight (main menu, pause, crash, settings) and the root overlay (`AppShell`) that shows the
right one based on the `uiState` store. All screens are compositions of ui-kit components.

## 2. Behaviour

On the portal home screen, avoid requesting browser autofocus inside the cross-origin frame. Keep keyboard navigation through Tab and the initial focus for standalone play.
The [course picker](target-course.md) shows the current objective. Count active sites in the Targets tab,
show “All targets cleared” when empty and keep the last hit in the flight summary.

1. `uiState.screen` ∈ `menu` · `garage` · `flight` · `paused` · `crashed` · `settings`. New players enter `flight` on the pad.
2. Transitions (pure function `transition(state, action)`; invalid actions are ignored → same state):

| From | Action | To | Side info |
|---|---|---|---|
| menu | `openGarage` | garage | Enter workshop |
| garage | `play` | flight | Distance Run, `runId` +1 |
| flight | `pause` | paused | |
| paused | `resume` | flight | |
| paused / crashed | `restart` | flight | `runId` +1 |
| flight | `crash(cause)` | crashed | `crashCause` set |
| menu / paused | `openSettings` | settings | `settingsReturn` = previous |
| settings | `closeSettings` | `settingsReturn` | |
| garage / paused / crashed / settings | `toMenu` | menu | Close the session |

3. The game reacts to `runId` changes (start/reset a run) and to `screen` (`flight` = sim running; anything else = sim paused).
4. **AppShell** renders the HUD whenever screen ∈ {flight, paused} (and settings opened from pause),
   plus the screen overlay for non-flight screens. Distance Run results replace the HUD (§9). It imports theme CSS once.
5. **MainMenu** displays Tactical Missile Launcher as the heading, `DISTANCE RUN` (primary, lg, autofocus) and `SETTINGS` (secondary). Show Sandbox from the first menu and unlock the builder on career victory. After the opening show [Drone Campaign](desert-front.md) and its lock. Only a saved win over Voss opens it from the menu or Chapter 1 victory shortcut. Show Chapter 2 progress against the same 23 missions. Open the shared launch pad and use the same workshop for both fleets. Retain Fly again and Watch replay. During MQ-9 flight show “Left click to release” on desktop or a Release button on touch until the payload drops.
6. **PauseMenu**: a `Modal` titled `PAUSED` — `RESUME` (primary, autofocus), `RESTART`, `SETTINGS`, `MAIN MENU` (ghost).
   Esc / close → resume.
7. **Garage** shows results after impact, with Retry, Workshop, Main menu and replay when recorded.
8. **SettingsScreen** has sections for *Graphics* (presets, [Adaptive resolution](graphics-settings.md#9-adaptive-resolution) and individual overrides), *Controls* (see §8), *Display* (units, FPS and reduced motion) and *Audio* (master, effects and ambience levels). It also provides
   `BACK` and `RESET DEFAULTS` buttons. Each change calls `onChange(patch)` immediately (live apply).
9. All screens: landscape-first, scrollable if taller than viewport, safe-area padded.

## 3. Parameters
None beyond ui-kit tokens and settings limits.

## 4. Interfaces
- `src/game/stores`: `createUiStateStore()` → `{ screen, crashCause, runId, settingsReturn, dispatch(action), openGarage(), play(), pause(), resume(), restart(), crash(cause), openSettings(), closeSettings(), toMenu() }`; `transition()`; type `UiAction`.
- `src/ui/app-shell`: `AppShell` props `{ ui: UiStateView, actions: UiActions, hud: HudView, settings: SettingsView, career: CareerView, controlsSlot? }`;
  `mountAppShell(container, props)` → unmount fn. `UiStore` satisfies both `UiStateView` and `UiActions`.

## 5. Rendering / Assets
DOM overlay above the canvas (`--z-screen`, modals `--z-modal`).

## 6. Out of scope (this stage)
Vehicle selection, briefing and loading screen.

## 7. Acceptance criteria
- [x] Transition table enforced (unit tests), invalid actions ignored.
- [x] AppShell shows MainMenu for `menu`, HUD for `flight`, Pause modal for `paused`, Garage with results for `crashed`.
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
### Workshop

Keep the rocket visible between two compact readouts. Lead with the hit or miss, distance, earnings and any upgrade delta. Expand the result to inspect peaks and payout sources. Keep failure guidance visible. Group cash with the category shortcuts. Use icons, names, level meters and prices in the list. Reserve solid amber for the recommended affordable upgrade and primary launch action. Open the row to compare benefits. Keep the ready count, region, fleet index and track requirement accessible without repeating them as headings. Leave the launch pad clear of impact thumbnails, including on return from replay.

Pin an upgrade count and meter beside the next rocket. Count each level above the previous rocket’s cap up to the current cap for each track. The first purchase shows 1/48 upgrades even with 0/6 tracks maxed. Structure adds one step on Khorramshahr and none on Sejjil. Hide the meter in practice and on the final rocket. Keep the price visible and expose the full track requirement to assistive technology.

Stage 20B owners include `src/ui/screens/garage.tsx`, `src/ui/screens/garage.css`, `src/ui/app-shell/app-shell.test.tsx`, `src/game/distance-goals.test.tsx` and `src/ui/screens/flight-guidance.ts`. Pin campaign guidance, current and next rocket, maxed track requirement and full price outside the scrolling shop. Leave the animated model visible between the report and the campaign brief. Stack the shop beneath the preview on phones. Provide direct navigation to Flight, Impact, Income and practice. Give every affordable choice a yellow price button. Limit practice and mission preview to standalone builds.

Highlight the next vehicle once the current tracks are full. Show locked, available and equipped states for the Sarmat purchase. In standalone builds preview any mission from Targets, including a direct jump to the finale. Use a loaner, hide level editing during the preview and offer Return to career. See [Island offensive](island-offensive.md).
Keep the Garage and Targets navigation. Label the Garage tab Workshop on results. Give the workshop a clear title, a balance
strip, a row per upgrade with its level, expandable benefit and price, then the practice
controls. Keep Play or Retry accessible while scrolling the workshop.

The name of each career upgrade opens a comparison without spending cash. Show the
current and next level with their benefits, including changes to equipment. Only one
comparison opens at a time. Keep it current after buying and close it on entering
practice. A completed track shows only the installed benefit. Show the first compatible vehicle on a locked track. Exclude unavailable tracks from the maxed count. Animate the change
in the comparison and level fill without continuous motion or timers, respecting
reduced motion. The price button stays separate and is the only way to purchase.

- [x] Test previews before purchase, across a level change, at maximum and in practice.

Display the nearest purchase and its remaining cost with a progress bar.
When the balance covers at least one item, announce how many upgrades are ready. Show
completion when all tracks are full. Refresh immediately on purchases and reset.

In both the garage and post-flight workshop offer Reset whenever career progress exists. The inline
confirmation names all three, explains that the next career starts at the advance scout, and offers
Cancel (initial focus, also Escape) and Reset. Cancelling keeps the current selection.
After confirmation refresh the target count and selection immediately.
Remove play and purchase actions during confirmation. After reset, offer Undo reset in the
same place until the next career Play. A confirmed results reset opens the 122mm garage and clears the old report. Keep settings, best distance and the sandbox layout. Restore trees and buildings.
Open the workshop from Distance Run. Keep it available from the result screen. The translucent upgrade panel sits beside the 3D view,
leaving 56% of the width clear on desktop. At widths ≤940 px or heights ≤620 px use compact spacing.
In portrait at widths ≤760 CSS px, use a scrollable bottom sheet up to 62% of the viewport height for the garage and 78% for results. Keep the main action within reach while scrolling.
Retain 44 px tap targets and allow the list to scroll.
The garage shows Distance Run, Main menu and Play. Results show last distance and earnings, Retry (restart)
and Main menu. Hide the flight HUD on results. Both workshop views show cash and a visible warning if progress cannot persist. Expand the balance to see best distance and income per metre. Display distances in the selected units, retaining
the per-metre rate used by the economy.

The seven tracks use [career](career.md) prices. Show their current level, the benefit of the next level on expansion
and a disabled price when funds are insufficient. Maximum level shows Max. Use the same shop on both
screens and report successful upgrades accessibly. Use a compact numeric level counter per track.
Show current and next Fuel in seconds, Propulsion in m/s, and Income to two decimals per metre.
For Controls, highlight horizontal fins at 1, vertical fins at 14 and the wing at 28.
Preview quicker turns for Controls levels 2, 4, 6, 8, 10 and 12. Between milestones show the next improvement level where applicable.
Preview purchases in the garage or on the next pad if bought on the results screen.
Structure offers the Mach 1 shield, then a 7 G → 9 G increase. After both purchases show
both benefits and disable the Max button. Use the same row on results and in the garage.
If the current or next Propulsion level can reach Mach 1 without a shield, mark the shield
as required in the Structure row with warning emphasis. Players can still choose their purchase.
Display the complete price even at 319 CSS px.

- [x] Verify 40-level prices and benefits, both Structure purchases and the pre-purchase shield warning in `app-shell.test.tsx`.

### 9.1. Distance Run practice (implemented)
Offer independent **Test upgrades & rockets** and **Unlimited fuel** switches in the garage and results.
Both start off. Either enables practice for the next run. Test upgrades & rockets starts with the owned
rocket and levels. Offer a labelled Practice rocket selector beside the current vehicle name, above the upgrade sliders, with all five names in fleet order. Update the workshop preview and next launch without changing ownership. Replace purchase buttons with minus, a whole-level slider and plus for each of Fuel,
Propulsion, Controls, Structure, Income, Warhead and Radius. Show the level, cap and current benefit on each row.
Disable steps at the limits. Show the test Income rate without crediting any earnings.
Preview the fuel level even with Unlimited fuel enabled and show that fuel is unlimited.
Remember edits on Retry. Turning Test upgrades & rockets off discards edits immediately.
Show that practice leaves career cash and best distance unchanged. Show the active levels and
benefits, hide the career rate, purchase prompts, reset and undo, and keep Play, Retry and Main menu.
Turning both off restores career controls and the saved levels. Keep the finished run’s distance,
loss and payout independent of these switches. For a practice result, replace the payout with
“Practice” and “No payout”. Keep the same summary focus and selected distance units.

- [x] Cover both switches, independent reversal, active equipment, purchase and reset protection
      and stable results in `app-shell.test.tsx`.

## 10. Leaving a run (implemented)
Before launch, Main menu returns directly to the opening screen. Batch pause and quit so the dialog stays hidden.
After takeoff, Pause offers Resume, Restart, Settings and Main menu. Leaving a run banks earned cash once,
keeps purchases and releases flight controls.

## 11. Post-animation Distance Run results (implemented)

Use **Mission clear** for campaign wins, **Base damaged** for a partial Iron Gate hit and **Target missed** for a miss.
Show the results only when the game transitions to `crashed` after the end animation.
In paid results, itemize ring cash as Rings +$N whenever positive, even without a target hit. Distance pay excludes rings, target cash and video bonuses. Only distance pay counts toward video multipliers. Preserve the existing breakdown when ring cash is zero or absent. Practice and sandbox never show ring rewards.
Show the workshop immediately alongside the 3D preview. Keep Retry prominent, Main menu available and replay optional. Show the signed distance change after upgrades, spendable balance, next vehicle and progress toward maxing every current track. Buying the next vehicle requires all tracks at their vehicle caps and sufficient cash. Preview and purchase actions trigger renderer feedback. Only offer optional rewarded video after a paid run if available. Offer a choice of 2.5× distance pay, or one permanent level on each open track plus double distance pay. Show the current vehicle cap limit and allow only one claim, with no automatic playback.
Guide launch angle on the pad and start at automatic full power. Introduce steering for the active input after launch. Show the active objective and the [defence alert](base-defence.md) at each defended site. Mark locked objectives with their required vehicle outside practice. After clearing the fortress in career, announce victory over Marshal Voss and offer **Fly again**.
Show “Mach 1 shockwave” with the Structure shield requirement on unprotected crossing,
“Structure limit” on overload, otherwise “Flight complete”. Distinguish misses from wins with Retry or Next launch respectively. Pin the report independently of the shop. Label the career values “Distance” and “Earned (USD)”.
Practice uses the labels in §9.1.
In the expandable flight result, display peak speed and peak altitude as plain text in the
selected units (m/s and m, or mph and ft). Distance already shows the furthest whole metre
reached. Remove the graphs, fuel history, chart heading and flight time slider. Preserve
the bonus breakdown and focus on the summary.
After resizing or rotating the viewport, keep Retry reachable. Scroll exceptionally tall
summaries within the available safe area. The expanded workshop scrolls independently.
Keep enough space for at least one editable row on a 640 × 360 landscape display.
On overload, put “Tip lost”, “Fin lost” or “Wing lost” beside the heading per [HUD §8](hud.md).
Keep the loss for the finished run unchanged as upgrades are purchased. Announce it with the result.
Show a plus sign and dollar amount for a career run independently of the spendable cash balance.
Distance and Best both follow the [HUD](hud.md) setting. Preserve the shop, Retry and Main menu.
No timed exit or automatic retry. Move focus to the summary on arrival, never Retry. Prevent
Space and Enter key repeats from activating result controls, while allowing deliberate keyboard,
pointer and touch actions. Buying an upgrade leaves the summary intact.

- [x] Test the arrival transition, units, balances after a purchase, focus and repeated keys.
- [x] Verify the recorded loss survives Controls purchases and clears for a fresh run.
- [x] Test the direct workshop, optional replay and return to results.

### Workshop purchases

Keep the next rocket or Sarmat's nuclear warhead in a compact purchase row at the bottom of Campaign progress, visible independently of scrolling mission details, upgrades and reward offers. Retain the current practice controls. Use a rocket or trefoil emblem, item name, one short status and a price. When locked, show requirements or progress and a disabled price. When unlocked but short on cash, show the missing amount. Use yellow for affordable upgrade choices. Only affordable purchases get a gold edge, illuminated icon and a brief gleam every five seconds, disabled for reduced motion. Show the owned payload as a switch and distinguish equipped with a steady mint accent. Preserve the existing purchase, level, vehicle and practice rules.

Fit the longest rocket name on one line at 568 × 320. When the vehicle card already shows an affordable purchase, omit redundant purchase tips. Keep mission rules and loss advice. In workshops that sell Nuclear, wait for ownership before declaring all upgrades owned. On the finale guide the player through any missing Warhead levels, purchase, equip and amber zone in order. Buying, toggling or resetting must refresh this guidance immediately.

Owner files include `src/ui/screens/garage.tsx`, `src/ui/screens/garage.css`, `src/ui/screens/payload.tsx`, `src/ui/screens/garage-purchases.test.tsx` and `src/ui/screens/flight-guidance{,.test}.ts`.

## Changelog

- 2026-12-20 — Added Drone Campaign to the returning menu and real victory result. Opening and practice remain separate.

- 2026-12-19 — Reconciled result labels and guidance with the current campaign. Removed obsolete launcher damage and raid instructions.

- 2026-12-18 — Adjusted narrow rocket labels and purchase hints for the current payload state. Verified that a paid career reset restores the locked starter offer and undo restores the owned payload switch.

- 2026-12-19 — Implemented persistent rocket and nuclear purchase rows. Eight workshop tests cover locked, saving, affordable, owned and equipped states, switching tabs and preserving cash in practice. Checked nine viewport sizes from 320 × 568 to 1216 × 684, including touch purchases and the payload switch.

- 2026-12-18 — Specified ring earnings and reward exclusions in `src/ui/screens/garage.tsx`, covered by `src/ui/app-shell/app-shell.test.tsx`.

- Removed the initial portal Play autofocus request rejected by Chrome in framed games.

- 2026-12-19 — Removed the site thumbnails and arrow. Tested unobstructed results before and after replay.
- Added the home builder lock, Sarmat gate and compound health. Removed Daily and approaching attackers. All affordable upgrades share the same yellow button.

- Compact workshop — Combined the balance and shortcuts. Made flight details and earnings sources expandable. Verified the result disclosure and purchase progress in the distance goals suite.

- 2026-12-18 — Implemented per-rocket upgrade progress, early Controls turn previews and the Threat stopped result. Verified purchases, tier limits and results in the distance goals and app shell suites.

- 2026-12-18 — Implemented Stage 20B workshop shortcuts, pinned progression, recommended upgrades, comparison access and distinct launch actions. Checked purchase and navigation tests and isolated Chrome layouts at 319 × 780, 390 × 844, 640 × 360, 821 × 462 and 1280 × 720.

- Added the preview and paid equipment controls in `src/ui/screens/{garage.tsx,garage.css,payload.tsx,target-list.tsx}` and `src/game/mission-workshop.test.tsx`.

- 2026-12-18 — Removed the opening replay button. Verified the Play-only title and return to normal navigation in `src/ui/app-shell/app-shell.test.tsx` and both regular menu actions in `src/ui/screens/city-preview.test.tsx`.
- 2026-12-18 — The vehicle row shows the practice selector so the fixed footer cannot cover it. Reset confirmation includes building damage.
- 2026-12-18 — Added the Practice rocket selector to the workshop and results. Tested switching to a locked rocket with custom levels and restoring the owned rocket while Unlimited fuel stays on.

- 2026-12-18 — Distinguish 2.5× distance pay from the capped upgrade bundle and double daily reward.
- 2026-12-18 — Integrated the workshop into results, added vehicle progression, track preview callbacks, optional paid-run rewards, upgrade distance comparison and victory. Updated launch hints, campaign numbering, incoming alerts and launcher damage. Checked the UI with unit tests and isolated Chrome layouts at 319 × 780, 390 × 844, 640 × 360 and 1280 × 720.
- 2026-12-15 - Made Distance Run the sole playable route and retained workshop, replay, practice and settings.
- 2026-12-15 — Add independent audio levels and reduced motion.

- 2026-12-14 - Added [sky rings](sky-rings.md) to Distance Run.
- 2026-12-13 — Verified the centered impact report and Retry. Preserved result state through replay.
- 2026-12-13 — Implemented the upgrade workshop and centred results. Covered all five
  previews, optional replay, practice and target navigation from the new result panel.
- 2026-12-13 — Specified the Distance Run workshop, animated upgrade comparisons and
  centred impact summary with opt-in replay.
- 2026-12-13 — Included targets in the garage reset prompt, confirmation and undo. Tested cancellation,
  selection and a fully cleared profile with no cash or upgrades.
- 2026-12-13 — Verified the portrait results list shows nine remaining with
  Radar selected after a Tank clear, and the practice result has no payout.
- 2026-12-13 — The Targets tab must count and list remaining choices only and
  show “All targets cleared” when empty. Preserve the last hit in the results.
- 2026-12-13 — Limited scrolling to the centre of the results sheet. Verified the header
  and footer after focusing the last upgrade and resizing from 640 × 360 to 1280 × 720.
- 2026-12-13 — Replaced the charts with peak readings in the results header. Added a slider and two step buttons for each temporary upgrade.
- 2026-12-13 — Specified plain-text peak results and independent practice level controls.
- 2026-12-13 — Added the three garage tabs, cash breakdown, synchronized report and ghost setting. Verified selection, daily progress and chart scrubbing in the portrait preview.
- 2026-12-13 — Specified Distance Run navigation for upgrades, a list of ten
  [targets](target-course.md) and [daily challenges](daily-challenges.md). Show
  [flight charts](flight-history.md) after the impact animation, a reward breakdown,
  and a switch for the personal-best ghost. Keep Retry and Main menu available.
- 2026-12-13 — Verified the Adaptive resolution switch, fixed cap and preset reset in Settings.
- 2026-12-12 — Added practice switches, read-only equipment previews and practice results to
  `garage.tsx` and `garage.css`. Tested switching and restoring career controls in `app-shell.test.tsx`.
- 2026-12-12 — Specified reversible practice options and the separate practice result in §9.1.
- 2026-12-12 — Implemented numeric levels, current and next benefits, the shield reminder
  and dedicated Mach 1 results in `garage.tsx` and `garage.css`. Added purchase, loss
  and retry coverage in `app-shell.test.tsx`.
- 2026-12-12 — Specified a Structure reminder one purchase before the Mach 1 threshold.
- 2026-12-12 — Specified numeric levels, live benefits, Structure progression and Mach 1 results.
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
- 2026-12-12 — Show the full title from [game overview](game-overview.md), sized to fit narrow screens.
- 2026-12-12 — Reduced phone row padding to fit all five initial upgrades above the action bar.
- 2026-12-12 — Implemented the Distance Run garage and results, with a shared responsive shop, career actions and accessible purchase feedback.
- 2026-12-12 — added secondary-alias confirmation and clearance for the sticky header on phones.
- 2026-12-12 — Implemented a responsive bindings table, capture and swap dialogs, steering options,
  sticky navigation, and a live read-only controls table on pause.
- 2026-12-12 — specified control capture, settings and live pause hints.
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-11 — graphics presets now Low/Medium/High/Ultra with per-option overrides (SettingsScreen uses the `GraphicsSettings` section: preset + toggles + option rows); see [graphics-settings](graphics-settings.md)

## Campaign steering labels
The [fleet](campaign-flight.md) has fixed exterior equipment. Describe controls by handling (pitch, yaw and roll, improved glide) instead of promising new physical parts. Show reduced thrust or steering after an overload without claiming a specific part is absent on a hull that may lack that part. Owners include src/ui/hud/format.ts and src/ui/screens/garage.tsx.

- 2026-12-18 — Updated control previews and overload feedback to match the new fleet.

## District preview and opening (implemented)

Owner files: `src/ui/screens/main-menu.tsx`, `src/ui/app-shell/app-shell.tsx`, `src/game/app.ts` and [city view](city-view.md). The first title screen offers a Steering switch (Mouse or WASD) above Play on desktop. Hide the steering switch on touch. Repeat the switch in Controls and update the pause guide, flight hint and mouse centre ring for the selected scheme. Play starts the opening automatically and goes directly to the pad. Later menus offer Distance Run, Sandbox and Settings. There is no separate replay action. The standalone workshop target list offers a toggle for each district and restores the previous view on exit.

In portrait reserve space beneath the title. Use the campaign launcher position for menu and workshop, preserving the same island through transitions. The root view offset is 0.30 frame heights for the workshop vehicle, 0.24 for districts.

## Campaign priority

Owner files: `src/ui/screens/{garage,target-list}.tsx`, `target-list.css`. Show the active ground objective, course position, distance and payout above the workshop stats. Label the scout, valley truck and tank column as moving. Show remaining base health in the workshop and HUD.

- 2026-12-18 — Verified Play, Skip, manual replay, active ground objective, parked truck labels, optional incoming countdown and district previews. The [opening film](opening-film.md) gets a fresh first Play after the version change.

- 2026-12-18 — Added the career reset confirmation to the results workshop. Checked the 122 mm garage and Undo reset in Chrome.

- 2026-12-18 — Verified the scout marker, moving truck labels, campaign reset, desktop wheel toggle and the checked state after reload.

- 2026-12-18 — Implemented desktop steering selection. Tested Mouse and WASD selection and matching hints. Owners include src/ui/screens/{steering-choice,controls-settings,binding-table}.tsx, src/ui/screens/screens.css, src/ui/hud/{career-hud,hud}.tsx and the app-shell and controls-settings tests.
