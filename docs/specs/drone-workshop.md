# Shared drone workshop

Status — implemented and tested locally

Owner files — `src/ui/screens/{garage,drone-workshop.test}.tsx`, `src/ui/hud/career-hud.tsx`, `src/ui/app-shell/{types.ts,app-shell.test.tsx}`, `src/config/progression.ts`, `src/sim/arc-run.ts`.

Chapter 2 uses the same garage, seven upgrade tracks, practice controls, sandbox selector, target list, marker and flight report as Chapter 1. Keep the markup structure, styling, actions and prices shared. Read vehicle names and counts from the active career. Practice and reset copy should identify the active fleet.

Only the last vehicle of each fleet qualifies for the final payload. Show the S-70 requirement throughout the drone campaign, including while the course has no selectable target. X-47B still has a vehicle purchase ahead. Keep the Warhead 40 requirement. The Chapter 2 victory screen must not offer entry into itself.

Verify both selectors, purchase and unlock hints, the payload gate and original rocket behavior with the UI tests.

Show actual cruise speed and nominal full-power seconds before release. Use the same per-aircraft travel scale and capacity as the flight model. Preserve Chapter 1 readouts and the shared markup. Check all six aircraft.

Follow the [departure profiles](drone-departures.md) on the shared pad. Label the slider Climb angle for vertical and runway takeoffs. Keep Launch angle for the rail. Use the existing hint to explain each takeoff and give defence warnings priority. Show the MQ-9 desktop release hint and touch action only after liftoff while the session permits release.

## Changelog

- Verified all six aircraft previews, departure hints, angle controls and the MQ-9 liftoff gate in the shared UI tests.
- Reused the campaign workshop and verified speed and duration previews against the drone travel scale.
