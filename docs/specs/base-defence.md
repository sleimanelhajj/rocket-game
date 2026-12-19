# Base defence

Status implemented and verified locally · Stage 1

Owners — `src/sim/base-defence.ts` and `src/sim/base-defence.test.ts`.

One arcade challenge per flight, only for the active Airfield hangar (7), Maintenance hangar (44) or Iron Gate (43). Start a 1.1 second scan within 6,100 horizontal game metres of the marker. At the end of the cue, check the game's altitude above ground once. Outside 250–1,800 m the challenge clears. Inside, including the edges, launch a 1.8 second incoming animation. Changing altitude then cannot cancel it.

Hold one pitch or yaw direction at 65% or more for 0.23 seconds during the animation. Read the game's smoothed steering after movement so the turn affects the flight. Releasing or reversing resets that axis. A successful hold wins a tie with the deadline. Freeze incoming progress at evasion and advance a separate escape animation over 0.6 seconds. A missed dodge reports a catch once. No phase changes after clear, evasion or catch. The encounter never changes flight physics or rewards.

## Changelog

- Use the same encounter on the two airfield missions (15 and 16) and Iron Gate (22). Each flight binds only its selected objective.

- 2026-12-19 — Confirmed the Airfield hangar and Iron Gate challenges, missions 15 and 21. Local Chrome flights exercised both altitude exemptions, a catch and an evasion. The HUD, pause and retry use the same recorded phase. Bank [collected rings](sky-rings.md) and distance when intercepted.

- Implemented the scan, single dodge and terminal states. Tests cover both objectives, unrelated missions, altitude edges, paused time, steering reversals, simultaneous inputs and a fastest-hull flight.
