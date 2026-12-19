# Creative sandbox

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `src/config/sandbox-layout.ts`, `src/game/{arc-session,play-modes.test}.ts`, `src/ui/app-shell/{app-shell.tsx,types.ts,app-shell.test.tsx}`, `src/ui/screens/{garage,main-menu,play-modes,play-modes.test,city-preview.test}.tsx`, `src/ui/screens/{screens,play-modes}.css`, `src/ui/hud/career-hud.tsx` |
| Stage | 1 |
| Depends on | [Arc run](arc-run.md), [Career](career.md) |

## 1. Purpose
Build a free city and fly against it after career victory.

## 2. Behaviour
1. Show Sandbox on the home menu. Disable it until career victory and explain how to unlock it.
2. Offer all rockets with maximum upgrades, optional unlimited fuel and compatible nuclear payloads. Remove daily flights. Disable attackers, defence, rewards and campaign goals.
3. Select a model and tap a lot to place or replace it. Support erasing, clearing the grid and undoing edits. Save the layout locally outside career. Ignore corrupt or inaccessible storage.
4. Keep damage across retries and rocket changes. Restart sandbox to restore the island while retaining placements. Restore owned equipment and career scenery on exit.

## 3. Parameters
Nine columns, seven rows, 44 m spacing. The centre column aligns with the launcher, with rows 944 to 680 m north of it. Lot IDs start at 1000 in reading order.

## 4. Interfaces
CareerView exposes mode, sandboxUnlocked, layout, setLayout, startSandbox and exitMode. The layout module stores validated model and lot pairs and derives world coordinates.

## 5. Rendering / Assets
Reuse city buildings, tanks, radar and barracks. Match the editor to the flight direction with the launcher below the grid. Keep flight and return controls accessible. Leave the launch pad free of site thumbnails.

## 6. Out of scope
Online sharing and persistent sandbox damage.

## 7. Acceptance criteria
- [x] Gate sandbox on career victory and isolate career progress.
- [x] Edit, clear, undo and reload a city. Launch against the placed objects.

## 8. Open questions
None.

## Changelog

- 2026-12-19 — Removed the sandbox thumbnail slot and aligned the controls to the end of the layout.
- 2026-12-22 — Replaced daily scenarios with a home menu sandbox and locally saved city editor.
- 2026-12-19 — Added the daily card, sandbox controls, mode HUD and matched site views. Verified mode selection, flight, reset and career return in isolated Chrome profiles.
- 2026-12-19 — created.
- 2026-12-19 — implemented sandbox, UTC rotation and separate local records. Island tests clear the first two scenarios at 45° and the remaining three at 27° with neutral steering.
