# Moving course targets

Status is implemented. Owners are src/sim/world/{target-course,course-roads}.ts, src/render/environment/course-view.ts and their target-course, city-sites and course-view tests.

Use flight seconds for every position. The Scout travels toward the pad along +Z at 3.5 m/s for 65 m and waits there. The valley truck advances at 14 m/s from row one to the barracks apron. Its marker, replay and collision follow the same pavement.

Use the same deterministic pose for drawing, visibility, marker placement, swept collision and splash. Return a snapshot at contact that stays put if sampled again. Static props keep identity. Preserve roads, terrain and save IDs.

The five tanks on the Iron Gate road are one moving objective. Space them by 32 game metres, advance each by 11 game metres per second up to 590 m and track the lead tank. Share the route with contact and replay. Activate after Stonecross or during free flight.

## Changelog

- Shortened the valley approach to avoid the editor meadow and added the convoy road.

- 2026-12-18 — Kept the valley run and retired the second delivery.

- 2026-12-18 — Removed the plaza circuits and shortened the ridge approach. Both trucks still follow the road surface to adjacent lanes at the barracks.

- 2026-12-18 — Implemented shared vehicle and Scout movement. Checked both city circuits for 100 seconds at 0.1 second intervals and tested replayable poses, contact snapshots and road height.

- 2026-12-18 — Specified movement, shared contact poses and clearance tests.
