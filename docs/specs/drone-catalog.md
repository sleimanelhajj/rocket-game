# Chapter 2 fleet

Status — implemented and tested locally

Owner files — `src/config/{career,finale,target-course,drone-airframes}.ts`.

See [Chapter 2](desert-front.md) for the shared campaign contract.

The career’s optional `drone` flag selects the aircraft catalogue when true. Missing or false keeps the original Chapter 1 vehicles. Both use the same seven tracks, upgrade prices, rewards and purchase requirements. Each purchase requires the listed price and full upgrades on the current vehicle.

| Aircraft      | Price | Level cap | Structure cap |
| ------------- | ----: | --------: | ------------: |
| FPV quad      |     0 |         8 |             0 |
| Shahed-136    |   100 |        16 |             0 |
| MQ-9 Reaper   |   500 |        24 |             1 |
| Kızılelma     |  3000 |        32 |             1 |
| X-47B         |  3250 |        36 |             2 |
| S-70 Okhotnik |  3250 |        40 |             2 |

The final two aircraft divide Sarmat’s eight levels and purchase price equally. Only the last vehicle in each chapter unlocks missions 42, 43 and 30. Equipping the nuclear upgrade also requires warhead level 40.

Implementation and tests live in `src/config/career.ts`, `finale.ts`, `target-course.ts` and `career.test.ts`.

## Airframes

Use [the departure dimensions](drone-departures.md) in metres. For the FPV, the 225 mm diagonal between motor centres gives a square side of 225 / √2 mm. Add the 127 mm propeller diameter for its length and span. Ground height measures the model origin above the contact surface and excludes any scenery offset.

The shared catalogue in `src/config/drone-airframes.ts` follows the shop order. `droneAirframe(index)` returns the starter for an unknown index. The first interval covers vertical rise on the pad or wheel travel on the runway. The second covers the transition into flight. The rail launch is immediate. Speed, endurance and handling are fictional game multipliers.

| Aircraft      | Departure | Ground height (m) | Roll or rise (s) | Rotation (s) | Speed | Endurance | Handling |
| ------------- | --------- | ----------------: | ---------------: | -----------: | ----: | --------: | -------: |
| FPV quad      | pad       |             0.055 |             0.42 |         0.45 |  0.62 |         1 |     1.19 |
| Shahed-136    | rail      |              0.28 |                0 |            0 |  0.67 |         1 |     1.06 |
| MQ-9 Reaper   | runway    |               2.1 |              1.8 |         0.75 |  0.64 |         1 |     0.92 |
| Kızılelma     | runway    |              1.85 |             1.35 |         0.65 |  0.76 |       1.4 |      1.1 |
| X-47B         | runway    |                 2 |             1.55 |         0.72 |  0.73 |         2 |     0.96 |
| S-70 Okhotnik | runway    |               2.3 |              1.7 |          0.8 |  0.79 |         2 |     0.87 |

## Changelog

- Added metric dimensions, departure timing and handling for each aircraft.

- Split the final price and level band across X-47B and S-70. Preserved all seven tracks.
