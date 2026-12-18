# Moving course targets

Status is implemented. Owners are src/sim/world/{target-course,course-roads}.ts, src/render/environment/course-view.ts and their target-course, city-sites and course-view tests.

Use flight seconds for every position. The Scout travels toward the pad along +Z at 3.5 m/s for 65 m and waits there. Both approach trucks drive at 14 m/s from row one on their graded roads toward the gate and stop there. City supply trucks leave the plaza at 8 m/s and circle two blocks along existing streets. Their turns must clear buildings, parked cars, lights and sidewalks.

Use the same deterministic pose for drawing, visibility, marker placement, swept collision and splash. Return a snapshot at contact that stays put if sampled again. Static props keep identity. Preserve roads, terrain and save IDs.

## Changelog

- 2026-12-18 — Implemented shared vehicle and Scout movement. Checked both city circuits for 100 seconds at 0.1 second intervals and tested replayable poses, contact snapshots and road height.

- 2026-12-18 — Specified movement, shared contact poses and clearance tests.
