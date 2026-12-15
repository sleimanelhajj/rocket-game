# Feature timings

WebGPU frame intervals in milliseconds. FPS uses 1000 divided by the mean interval. CPU measures the mean synchronous update and render time. Calls and triangles use medians. Percentiles use nearest rank. Buffer dimensions come from individual frames.

Positive differences mean the first configuration took longer. A dash indicates missing data or unmatched buffer dimensions. These wall-clock measurements include scheduling and frame pacing. They cannot establish individual GPU pass times.

## Art3 · village feature switches

Each pair compares two 34-frame windows in the same daytime scene. The middle pair reverses the order. The sky continues moving. The mist switch leaves base haze in place. The rain switch suppresses visible streaks while other weather effects remain active.

| Run | Contrast | Buffer | Pairs | Frames per side | Full ms | Cut ms | Δ ms | Δ by window (ms) | CPU Δ ms | Calls full / cut |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high-0 | Daylight vs simplified lighting · partly cloudy | 1920×1080 | 3 | 102 | 27.06 | 27.39 | -0.33 | +3.52 / -1.35 / -3.16 | +0.04 | 172 / 172 |
| high-0 | Cloud coverage · partly cloudy | 1920×1080 | 3 | 102 | 28.51 | 25.95 | +2.55 | +2.79 / +5.21 / -0.34 | +0.37 | 172 / 172 |
| high-0 | Mist banks · mist | 1920×1080 | 3 | 102 | 27.17 | 27.15 | +0.02 | +1.36 / +0.46 / -1.76 | +0.37 | 172 / 172 |
| high-0 | Rain streaks · rain | 1920×1080 | 3 | 102 | 29.00 | 26.73 | +2.27 | +0.25 / +2.98 / +3.58 | +0.80 | 173 / 172 |

## Art3 · pavement comparison

The full surface, reflection cut and wet bypass use separate browser contexts. The reflection cut removes the reflected sky contribution. The wet bypass also resets shared wetness. Both contrasts use the same full surface reference and overlap. The bypass leaves terrain material calculations in place, so it cannot measure the whole terrain wetness cost. The clear view serves as a control for differences across runs. Window numbers match capture order, with no synchronization of animated weather.

| Run | Contrast | Buffer | Pairs | Frames per side | Full ms | Cut ms | Δ ms | Δ by window (ms) | CPU Δ ms | Calls full / cut |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high-0 | Rain · reflection term | 1920×1080 | 3 | 102 | 21.22 | 20.75 | +0.47 | +1.88 / +0.08 / -0.55 | -0.40 | 203 / 203 |
| high-0 | Rain · wet surfaces | 1920×1080 | 3 | 102 | 21.22 | 20.40 | +0.82 | +1.12 / +1.22 / +0.13 | -0.29 | 203 / 203 |
| high-0 | After rain · reflection term | 1920×1080 | 3 | 102 | 21.43 | 19.41 | +2.02 | +2.04 / +0.09 / +3.93 | -0.24 | 202 / 202 |
| high-0 | After rain · wet surfaces | 1920×1080 | 3 | 102 | 21.43 | 19.55 | +1.88 | +1.09 / +1.44 / +3.11 | -0.12 | 202 / 202 |
| high-0 | Clear · reflection term | 1920×1080 | 3 | 102 | 20.85 | 18.85 | +1.99 | +1.91 / +3.06 / +1.01 | -0.40 | 202 / 202 |
| high-0 | Clear · wet surfaces | 1920×1080 | 3 | 102 | 20.85 | 18.44 | +2.40 | +0.74 / +3.91 / +2.57 | -0.05 | 202 / 202 |

## Art3 · pavement measurements

Cells show buffer, positive frame count and mean interval in milliseconds. Folder suffixes identify the three configurations. The capture stores the same on-window labels for each.

| Run | Weather | Full surface | Reflection cut | Wet bypass |
| --- | --- | --- | --- | --- |
| high-0 | Rain | 1920×1080 · 102 · 21.22 | 1920×1080 · 102 · 20.75 | 1920×1080 · 102 · 20.40 |
| high-0 | After rain | 1920×1080 · 102 · 21.43 | 1920×1080 · 102 · 19.41 | 1920×1080 · 102 · 19.55 |
| high-0 | Clear | 1920×1080 · 102 · 20.85 | 1920×1080 · 102 · 18.85 | 1920×1080 · 102 · 18.44 |

## Weather by build

Each scene requests three 36-frame windows at one camera pose. Comparisons use matching scene labels, tiers and buffer sizes. Differences are Phase 3 minus Phase 2.5. A build comparison includes all changes between builds. A complete scene contains 108 frames. Paired rows use a second pass with the scheduled Phase 2.5 build and the same four views in immediate succession on both builds. The initial pass predates the scheduling change and includes extra Phase 3 weather views.

| Run | Scene | 2.5 buffer | 2.5 frames | 2.5 FPS | 2.5 mean ms | 2.5 p95 ms | 3 buffer | 3 frames | 3 FPS | 3 mean ms | 3 p95 ms | Δ ms | Δ % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high-0 | Village · clear | 1920×1080 | 108 | 43.16 | 23.17 | 39.10 | 1920×1080 | 108 | 31.02 | 32.24 | 57.00 | +9.07 | +39.16 |
| high-0 | Village · partly cloudy | — | — | — | — | — | 1920×1080 | 108 | 28.15 | 35.52 | 62.20 | — | — |
| high-0 | Village · morning mist | — | — | — | — | — | 1920×1080 | 108 | 28.87 | 34.63 | 56.80 | — | — |
| high-0 | Village · rain | 1920×1080 | 108 | 37.64 | 26.57 | 43.60 | 1920×1080 | 108 | 30.46 | 32.83 | 56.30 | +6.26 | +23.57 |
| high-0 | Pavement · clear | 1920×1080 | 108 | 54.87 | 18.23 | 27.30 | 1920×1080 | 108 | 47.88 | 20.89 | 34.60 | +2.66 | +14.60 |
| high-0 | Pavement · after rain | — | — | — | — | — | 1920×1080 | 108 | 43.20 | 23.15 | 36.00 | — | — |
| high-0 | Pavement · rain | 1920×1080 | 108 | 52.49 | 19.05 | 28.00 | 1920×1080 | 108 | 46.17 | 21.66 | 35.80 | +2.61 | +13.70 |
| medium-0 | Village · clear | 1788×1006 | 108 | 58.35 | 17.14 | 25.50 | 1788×1006 | 108 | 39.45 | 25.35 | 38.30 | +8.21 | +47.90 |
| medium-0 | Village · partly cloudy | — | — | — | — | — | 1788×1006 | 108 | 34.01 | 29.40 | 49.10 | — | — |
| medium-0 | Village · morning mist | — | — | — | — | — | 1788×1006 | 108 | 30.88 | 32.39 | 56.90 | — | — |
| medium-0 | Village · rain | 1788×1006 | 108 | 55.63 | 17.98 | 28.10 | 1788×1006 | 108 | 37.77 | 26.47 | 44.50 | +8.50 | +47.26 |
| medium-0 | Pavement · clear | 1788×1006 | 108 | 58.93 | 16.97 | 21.70 | 1788×1006 | 108 | 55.23 | 18.11 | 28.30 | +1.14 | +6.71 |
| medium-0 | Pavement · after rain | — | — | — | — | — | 1788×1006 | 108 | 59.15 | 16.91 | 20.50 | — | — |
| medium-0 | Pavement · rain | 1788×1006 | 108 | 59.30 | 16.86 | 23.80 | 1788×1006 | 108 | 56.46 | 17.71 | 27.00 | +0.85 | +5.03 |
| high-0 paired | Village · clear | 1920×1080 | 108 | 40.29 | 24.82 | 38.90 | 1920×1080 | 108 | 39.09 | 25.59 | 41.70 | +0.77 | +3.09 |
| high-0 paired | Village · rain | 1920×1080 | 108 | 37.64 | 26.56 | 42.00 | 1920×1080 | 108 | 34.70 | 28.82 | 44.60 | +2.25 | +8.48 |
| high-0 paired | Pavement · clear | 1920×1080 | 108 | 60.19 | 16.61 | 25.40 | 1920×1080 | 108 | 55.46 | 18.03 | 29.70 | +1.42 | +8.54 |
| high-0 paired | Pavement · rain | 1920×1080 | 108 | 54.45 | 18.37 | 30.10 | 1920×1080 | 108 | 49.33 | 20.27 | 33.60 | +1.90 | +10.36 |
| medium-0 paired | Village · clear | 1788×1006 | 108 | 50.23 | 19.91 | 31.80 | 1788×1006 | 108 | 52.04 | 19.21 | 33.10 | -0.69 | -3.47 |
| medium-0 paired | Village · rain | 1788×1006 | 108 | 46.82 | 21.36 | 34.10 | 1788×1006 | 108 | 49.42 | 20.23 | 33.80 | -1.12 | -5.26 |
| medium-0 paired | Pavement · clear | 1788×1006 | 108 | 59.95 | 16.68 | 17.70 | 1788×1006 | 108 | 59.83 | 16.71 | 17.20 | +0.03 | +0.20 |
| medium-0 paired | Pavement · rain | 1788×1006 | 108 | 59.80 | 16.72 | 19.50 | 1788×1006 | 108 | 59.82 | 16.72 | 17.70 | -0.00 | -0.02 |

## Rain compared with clear weather

Each column subtracts the clear mean from the rainy mean for the same view. The final column shows how this difference changed between builds.

| Run | View | 2.5 rain Δ ms | 3 rain Δ ms | Change in Δ ms |
| --- | --- | --- | --- | --- |
| high-0 | Village | +3.40 | +0.59 | -2.81 |
| high-0 | Pavement | +0.82 | +0.77 | -0.05 |
| medium-0 | Village | +0.84 | +1.13 | +0.29 |
| medium-0 | Pavement | -0.10 | -0.39 | -0.29 |
| high-0 paired | Village | +1.75 | +3.23 | +1.49 |
| high-0 paired | Pavement | +1.75 | +2.24 | +0.48 |
| medium-0 paired | Village | +1.45 | +1.02 | -0.43 |
| medium-0 paired | Pavement | +0.04 | 0.00 | -0.04 |

## Explosion and smoke

Impact covers the first 380 ms from the first observed crash frame. Smoke covers subsequent frames through the results screen. The hidden runs suppress the effects group while the simulation continues. The tour visits other viewpoints before the run. Adaptive resolution, first-use work and timing can differ.

| Run | Phase | Window | Capture | Buffer | Frames | FPS | Mean ms | p95 ms | CPU ms | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high-0 | 2.5 | impact | Tour | 1536×864 | 16 | 40.44 | 24.72 | 46.40 | 12.57 | 185 | 881167 |
| high-0 | 2.5 | impact | Hidden | 1536×864 | 19 | 44.51 | 22.47 | 48.90 | 10.58 | 181 | 880239 |
| high-0 | 3 | impact | Tour | 1536×864 | 16 | 40.58 | 24.64 | 44.50 | 11.44 | 185 | 887429 |
| high-0 | 3 | impact | Hidden | 1536×864 | 18 | 47.62 | 21.00 | 46.90 | 10.73 | 181 | 886223 |
| high-0 | 2.5 | smoke | Tour | 1536×864 / 1920×1080 | 92 | 34.77 | 28.76 | 49.90 | 9.52 | 185 | 880605 |
| high-0 | 2.5 | smoke | Hidden | 1536×864 / 1920×1080 | 101 | 44.05 | 22.70 | 33.50 | 9.29 | 181 | 880239 |
| high-0 | 3 | smoke | Tour | 1536×864 / 1920×1080 | 94 | 35.48 | 28.19 | 48.10 | 9.15 | 185 | 886931 |
| high-0 | 3 | smoke | Hidden | 1536×864 / 1920×1080 | 104 | 44.05 | 22.70 | 36.50 | 8.59 | 181 | 886223 |

## Explosion and smoke differences

Frames are grouped by recorded buffer size. Counts follow the order 2.5 tour / 2.5 hidden / 3 tour / 3 hidden. The first two differences compare tour minus hidden. The last two compare Phase 3 minus Phase 2.5. Each interval starts at the preceding frame, so transitions affect the first sample in a group. Small groups are particularly sensitive to individual slow frames.

| Run | Window | Buffer | Frame counts | 2.5 visible Δ ms | 3 visible Δ ms | Tour build Δ ms | Hidden build Δ ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| high-0 | impact | 1536×864 | 16 / 19 / 16 / 18 | +2.26 | +3.64 | -0.08 | -1.47 |
| high-0 | smoke | 1536×864 | 83 / 97 / 86 / 100 | +3.83 | +3.37 | -0.57 | -0.11 |
| high-0 | smoke | 1920×1080 | 9 / 4 / 8 / 4 | +10.99 | +11.87 | +4.36 | +3.48 |

## Capture notes

- medium-0 paired · Village · clear submitted 1939893 vs 1735383 triangles at the same pose. Treat this as a scene comparison only.
- medium-0 paired · Village · rain submitted 1939893 vs 1735383 triangles at the same pose. Treat this as a scene comparison only.
