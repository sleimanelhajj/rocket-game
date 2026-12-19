# Campaign playability

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `src/config/{campaign-regions,progression}.ts`, `src/game/{arc-session,player-input,app,intro}.ts`, `src/input/devices/{mouse-source,touch-source}.ts`, `src/sim/arc-run.ts`, `src/render/camera/course-marker.ts`, `src/ui/app-shell/{types.ts,app-shell.tsx}`, `src/ui/screens/{flight-guidance,impact-comparison,controls-settings,binding-table,target-list}.*`, `src/ui/hud/{career-hud,hud,target-marker}.*` |

This contract replaces older throttle, fuel coach and stick prompts. All campaign and practice launches use automatic full power up to the upgraded speed, with existing acceleration, stage transitions and coast when fuel ends. Keep finite fuel and unlimited practice. Ignore legacy throttle settings. Mobile steering starts anywhere on open canvas, stops on release/cancel, excludes UI and uses a text hint with no stick or slider. Retain mouse, WASD, optional tilt, wheel roll and angle controls.

Split the twenty missions into five consecutive regions of four. Display region and current objective in the workshop, explain the previous failure and remaining range in selected units, offer an angle suggestion after a short flight and highlight a useful uncapped upgrade. Preserve independent affordability and require all current levels. Every pair of purchases should show tangible differences in run performance or available capabilities. Keep all testing shortcuts.

At Westburn and Northgate, mark a nearby intact building that must survive the attempt. A new collapse fails that objective while distance income and damage persist. Re-evaluate intact landmarks on retry. Bracken and Alderwick require direct contact instead of area credit. Show special rules in briefings, on the pad and in flight. Practice remains separate. Present all regions through distinct landscape-oriented names and progress.

Keep the original flight camera, explosion, timing and briefing. When results open for a changed ground site, automatically show two small noninteractive views of that site beside the animated rocket. Use the same camera on launch-time and settled scenery, including terrain, trees and buildings. Capture only once per result, in memory, with no persistent files or separate comparison screen. Keep the pair through workshop purchases and replay. Discard it on restart, reset, exit or a mode change. Skip gracefully if canvas copies are unavailable.

The Daily tab carries one compact rotating loaner card. After victory expose Sandbox above the shop. In either [play mode](play-modes.md), use a dedicated short controls panel with the normal launch and career return actions. Keep the goal visible in flight. For sandbox offer a vehicle selector, fuel switch and restart with confirmation. Preserve the impact comparison and replay in both modes. See `src/ui/screens/{play-modes,impact-comparison}.tsx`, `src/game/site-survey.ts` and `src/ui/app-shell/app-shell.tsx`.

Early Controls upgrades increase yaw and roll authority every two levels from 2 through 12. Keep the level 1 pitch gain, larger level 14 fin upgrade, level 28 wings and existing maximum response. Each campaign tier shows progress for every purchase, including partial tracks.

A protected building lost outside the objective radius still explains the failure. Refresh the protected landmark as soon as the workshop shows another mission. Omit the protection instruction in both the briefing and the workshop when no eligible neighbour remains. Stopping an incoming threat earns defence credit and points the player back to the active mission. A defence success leaves the mission available.

## Changelog
- Capture at most one site view per display frame. Browser buffers may reuse the first image when both copies happen during one frame. Discard partial captures if a player leaves.
- Frame each pair around the blast footprint and any large structure struck. A small strike uses a close view and portrait layouts keep the same square crop.
- Replaced manual comparison with a passive pair on the results screen and defined the two extra mode entry points.
- Implemented full power, hands-free fuel management and drag-anywhere mobile steering. Verified early control gains and separate mission, protection and defence outcomes.
- Added five regions, four special objectives and a reversible before/after survey. See [pacing](campaign-pacing.md), [workshop](screens.md) and [terrain changes](impact-craters.md).
- Specified automatic campaign power, contextual guidance, regional objectives and site comparison.
