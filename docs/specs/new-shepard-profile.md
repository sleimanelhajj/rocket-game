# New Shepard NS-13 capsule profile

| Field | Value |
|---|---|
| Status | implemented |
| Stage | Civilian research replay |
| Depends on | [Coding standards](coding-standards.md) |
| Owner files | `src/civil/profile.ts`, `src/civil/profile.test.ts` |

## 1. Purpose

Reconstruct the vertical motion of the uncrewed New Shepard research capsule on 13 October 2020. A viewer can seek through ascent, free fall and recovery and see how altitude and vertical speed relate. The curve is an educational estimate. The mission summary supplies only a few observations.

## 2. Behaviour

1. Start at rest at liftoff. Match the reported maximum ascent speed at the estimated cutoff. Treat that speed as vertical in this one-dimensional approximation.
2. During coast use inverse-square gravity linearized around apogee. For distance fallen `x` from apogee and apogee radius `R`, use `x'' = g_apex (1 + 2x/R)` with zero speed there. The coast duration to the peak follows from matching the cutoff speed. Separation changes the phase label only.
3. Outside the coast, join estimated altitude, speed and acceleration values with quintic Hermite interpolation. Differentiate the same polynomial for both readouts. Allow acceleration to change abruptly at cutoff, where the readout takes the coast value. Represent reentry deceleration, drogue opening and main inflation as smooth changes. Settle into rest during the last half second.
4. Measure height above launch ground with upward positive. Add the inferred site elevation when comparing against sea-level references such as the 100 km Kármán line. Hold the endpoint states outside the replay.

## 3. Parameters and evidence

[Blue Origin's NS-13 update](https://www.blueorigin.com/news/new-shepard-mission-ns-13-launch-updates) gives the mission duration, maximum ascent speed and two capsule heights. Convert the published feet and mph directly to SI. The extra conversion digits do not imply measurement precision.

| Name | Value | Unit | Basis |
|---|---:|---|---|
| Flight | 609 | s | 10 min 9 s |
| Capsule apogee | 105754.6272 | m AGL | 346,964 ft |
| Launch ground | 1111.6056 | m MSL | 350,611 ft MSL minus 346,964 ft AGL |
| Peak ascent speed | 997.79328 | m/s | 2,232 mph |
| Cutoff and separation | 139, 155 | s | Estimated from reference events |
| Apogee | ≈244 | s | Calculated from coast |
| Reentry interpolation begins | 341 | s | Reference end of coast |
| Drogues and mains | 494, 510 | s | Estimated from reference events |
| Steady canopy descent | 7.2 | m/s downward | Illustrative |

The [NASA TechRise Blue Origin flight sheet, page 2](https://festorage.blob.core.windows.net/nasatechrise/files/nasatechrise-intropdf-6699bc05.pdf#page=2) gives a generic timeline. Subtract its seven-second liftoff offset to express intermediate events relative to liftoff. Its 239 s apogee and 615 s touchdown differ from the replay, which uses the coast calculation and NS-13 duration. [Blue Origin describes a gentle landing](https://www.blueorigin.com/new-shepard/experience). The final slowdown here is schematic. All intermediate samples, including peak descent speed, are modelled. No point-by-point NS-13 telemetry is assumed.

For scale, the same TechRise sheet gives sustained accelerations up to 3 g on ascent and 5.5 g on reentry. Subtracting about 1 g of gravity gives approximate upward coordinate acceleration bounds of 19.6 and 44 m/s² for checking the interpolated curve. The Earth approximation uses a spherical radius of 6,371 km and standard surface gravity of 9.80665 m/s².

## 4. Interfaces

`sampleFlight(seconds)` returns `altitudeM`, signed `speedMps`, vertical coordinate `accelerationMps2` and a readable `phase`. Coordinate acceleration includes gravity and differs from accelerometer readings. `EVENTS` supplies ordered time and label pairs. Named constants expose event times, peak values and launch elevation.

## 5. Rendering and assets

Pure TypeScript. No scene, input, clock or network dependencies.

## 6. Out of scope

Horizontal motion, booster recovery, vehicle design and control, selectable flight parameters, weather and a predictive aerodynamic simulation.

## 7. Acceptance criteria

- [x] At rest at both boundaries. Match all reported anchors and present events in order.
- [x] Exactly one altitude maximum. Signed velocity agrees with altitude changes, including through joins.
- [x] Coordinate acceleration agrees with velocity changes between events and follows local gravity within 0.01 m/s² on coast.
- [x] Slow progressively through recovery and reach rest smoothly with no altitude undershoot.

## 8. Open questions

None.

## Changelog

- 2026-12-15 — Specified the NS-13 reconstruction and evidence limits.
- 2026-12-15 — Implemented replay and verified all six profile tests, including continuity and touchdown precision.
