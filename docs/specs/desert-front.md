# Chapter 2 — Drone campaign

Status — implemented and verified locally

## Contract

Use the actual Chapter 1 game for both campaigns. The second fleet uses [individual aircraft departures, handling and sound](drone-departures.md), slower travel and manual MQ-9 release. Keep the same world, mission order, angle slider, launch area, player input, sensitivity, camera rig, HUD, upgrade layout, seven tracks, prices, replay, damage, effects, victory and restart rules. No parallel drift simulator, private shop, chapter controls, auxiliary camera or different map. The newer request for identical surroundings supersedes the desert valley. Label the entry Drone Campaign. Open the common campaign pad on entry. Returning to the main menu restores Chapter 1. Keep separate progress across reloads, reset and undo. [Standalone](campaign-chooser.md) opens both campaigns immediately. CrazyGames requires Voss victory for Chapter 2.

Use the existing Blender FPV, Shahed-136, MQ-9 Reaper, Kızılelma, X-47B and S-70 exports. Reuse the original five economy bands with one split between the last two aircraft. Only the final aircraft gets the final gate. The models use metric scale. Roles, speeds and timing are fictional. Maintain steering sensitivity in real seconds while reducing world speed and allowing the same reach. MQ-9 release uses primary click in flight or a touch action, never a press on the launcher or HUD. Use the exact same chase, workshop and replay paths as Chapter 1.

## Acceptance

Prove parity with regression tests, compare the same camera and workshop in a production browser, verify switching, isolation, saves, upgrades, replay and both distribution builds. Keep submission on hold.

Owner files — `src/game/{app,chapter-loader,player-input}.ts`, `src/render/missile/fleet.ts`, `scripts/runtime-delivery.ts`, `src/main.css`, shared career, flight, replay, rendering, workshop and their tests. See the linked specs in the documentation index.

## Local results

The full suite passed 1,545 tests, including six capped range comparisons at 27°. TypeScript, lint and standalone, Basic and Full builds passed. Chrome verified the Chapter 1 intro, pad, first clear and saved purchase. On an isolated unlocked profile, Chrome verified the FPV launch, impact, workshop, fuel purchase, replay, return to rockets and drone re-entry. Checked Reaper release on desktop and with touch emulation. A complete manual 23-mission drone run and physical phone testing remain open.

## Changelog

- Show both campaigns from the first visit and enable standalone drone testing for all visitors.

- Added [individual aircraft handling, gear and launch surfaces](drone-departures.md).

- Replaced the independent Chapter 2 design with a second fleet in the shared campaign.
