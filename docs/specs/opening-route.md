# Opening flight across the island

Status — implemented

Owner files — `src/game/{app,intro,opening-route}.ts`, `src/game/briefing.css`, `src/render/camera/opening-route{,.test}.ts`, `src/game/opening-route.test.ts` and `src/game/campaign-pacing.test.ts`.

On the first Play of a release, present the existing broadcast. Cut to the authored final command center and spend six seconds pulling back continuously over the live course to the normal prelaunch camera. Keep the objective and pad positions from the current world, frame both landscape and portrait, keep the ground below the lens and follow elevation changes. Show the distance remaining to the pad and a route indicator. Keep the HUD, controls, campaign clock, attackers and gameplay events off until the pad. Then allow launch without another menu. A subsequent play on this release resumes normally. Use the same release identity as the save for the film flag.

Skip intro or a failed video still leads to the route. Skip flight, Escape and Space take the player to the pad. Reduced motion uses a static view of the base before the cut. Stop on disposal and pause elapsed time while hidden. Missing course data must fall through to the pad. Count the full tour on both routes of the timing simulation.


## Changelog

- Scaled the return flight to six seconds including the final camera alignment. Checked the midpoint, clearance, exact launch pose, distance indicator, skip and disposal.

- Framed the 12 km route over the expanded command district. Checked the flyover and Skip flight in desktop and phone-sized Chrome.

- Added a single Play action for the first visit per build, release-specific broadcast markers, the live 30 km return with skippable distance overlay and direct pad handoff. Verified full playback on a phone-sized viewport and a skipped broadcast on desktop Chrome.

- 2026-12-18 — The live opening now follows the 20 km route to the pad. Verified the skip and first launch in the production preview.
