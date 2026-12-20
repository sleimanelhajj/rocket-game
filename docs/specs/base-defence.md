# Base defence

Status implemented and verified locally · Stage 1

Owners — `src/sim/base-defence.ts`, `src/sim/base-defence.test.ts`, `src/sim/arc-run.ts`, `src/game/arc-session.ts` and `src/game/arc-defence.test.ts`.

One arcade challenge per flight, for the selected Missile defence system (5), Bracken headquarters (20), Airfield hangar (7), Maintenance hangar (44), Prefect Soren (39), Stonecross headquarters (28) or Iron Gate (43). Start a 1.8 second scan within 7,200 horizontal game metres of the marker, capped at 85% of its launch range so shorter flights have time to climb. At the end of the cue, check the game's altitude above ground once. Outside 250–1,800 m the challenge clears. Inside, including the edges, launch a 2.4 second incoming animation. Changing altitude then cannot cancel it.

Hold one pitch or yaw direction at 65% or more for 0.23 seconds during the animation. Measure against remaining stick travel after damage. Publish the evaded HUD cue for 1.5 seconds of simulation time. Read the game's smoothed steering after movement so the turn affects the flight. Releasing or reversing resets that axis. A successful hold wins a tie with the deadline. Freeze incoming progress at evasion and advance a separate escape animation over 0.6 seconds. A missed dodge reports a catch once. No phase changes after clear, evasion or catch. The encounter never changes flight physics or rewards.

## Changelog

- Verified damaged steering and timed HUD clearance. Simulation and replay retain the evasion after the banner disappears.

- Extended the scan and reaction time and added missions 11, 13, 18 and 20. Verified all seven scan thresholds, timed catches and a late dodge on the fastest hull.

- Use the same encounter on the two airfield missions (15 and 16) and Iron Gate (22). Each flight binds only its selected objective.

- 2026-12-19 — Confirmed the Airfield hangar and Iron Gate challenges, missions 15 and 21. Local Chrome flights exercised both altitude exemptions, a catch and an evasion. The HUD, pause and retry use the same recorded phase. Bank [collected rings](sky-rings.md) and distance when intercepted.

- Implemented the scan, single dodge and terminal states. Tests cover both objectives, unrelated missions, altitude edges, paused time, steering reversals, simultaneous inputs and a fastest-hull flight.
