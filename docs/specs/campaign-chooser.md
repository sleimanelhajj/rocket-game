# Campaign chooser

Status — implemented and tested locally

Show two numbered campaign choices together from the first main menu. The rocket choice retains the opening on first play and Distance Run thereafter. Drone Campaign enters the shared FPV pad. Show Defeat Voss while locked. Returning to the menu restores the rocket profile. Keep steering, settings, victory, and Sandbox rules.

The regular Vercel address and other standalone review builds open both campaigns from the first visit. Use the same distribution rule as mission skipping and unlimited fuel. All visitors can choose drones without an account, special URL or browser pass. CrazyGames Basic and Full require a Chapter 1 Voss victory. Sandbox always requires that victory.

Verify the same access rule at menu, load and flight entry. Loading drones must leave the rocket intro pending and should never award a win, open Sandbox or grant equipment. While the chapter load panel is visible, startup finishing must leave the background menu hidden and inert until cancellation or entry. Preserve both saves, reset and undo even when only the drone fleet has progress. Never grant access from drone save data.

Owner files — `src/game/{app,chapter-loader,arc-session,career,campaign-save}.ts`, `src/ui/app-shell/{app-shell.tsx,types.ts}`, `src/ui/screens/{main-menu.tsx,screens.css}` and their tests.

## Changelog

- Removed the browser pass. Every standalone visitor can select drones under the existing review tools rule. CrazyGames keeps its campaign lock.
- Added first-visit campaign selection and support for drone-only progress.
