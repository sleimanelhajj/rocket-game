# Campaign chooser

Status — implemented and tested locally

Show two numbered campaign choices together from the first main menu. The rocket choice retains the opening on first play and Distance Run thereafter. Drone Campaign enters the shared FPV pad. Show Defeat Voss while locked. Returning to the menu restores the rocket profile. Keep steering, settings, victory, and Sandbox rules.

In standalone builds only, accept a private random link in the URL fragment. Remove the fragment from browser history immediately, check the pass against its SHA-256 digest, and remember the valid pass on this browser across releases. Ship only the digest. Invalid or unavailable access must leave the normal completion gate in force. No pass check on portal builds. This is a transferable playtest link for a local game, with no account privileges. Rotate the digest to revoke it.

Verify the same access rule at menu, load and flight entry. Loading drones must leave the rocket intro pending and should never award a win, open Sandbox or grant equipment. While the chapter load panel is visible, startup finishing must leave the background menu hidden and inert until cancellation or entry. Preserve both saves, reset and undo even when only the drone fleet has progress. Never grant access from drone save data.

Owner files — `src/game/{campaign-access,app,chapter-loader,arc-session,career,campaign-save}.ts`, `src/ui/app-shell/{app-shell.tsx,types.ts}`, `src/ui/screens/{main-menu.tsx,screens.css}` and their tests.

## Changelog

- Added first-visit campaign selection, a private standalone browser pass and support for drone-only progress. Verified fresh player locks, FPV entry, return to the rocket opening and browser reload in Chrome.
