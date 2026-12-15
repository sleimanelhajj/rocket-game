# Sky rings

**Stage 1 - Implemented**

## Distance Run

Give the player 12 additional airborne ring targets. Check crossings at the ring plane between consecutive game ticks, including fast passes. Each ring scores once per run. Consecutive passes increase the multiplier up to 3×. Missing a ring drops the streak. Keep the ten existing ground targets and their saves intact. Show collected rings and the pending award during flight and itemize the bonus at results. Only a finished career run pays out. Practice, replay and abandoned runs never award ring cash.

| Ring | Distance north (m) | East (m) | Height above pad (m) | Radius (m) | Base award ($) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 28 | 0 | 6 | 4.8 | 2 |
| 2 | 64 | 0 | 4.5 | 4 | 3 |
| 3 | 135 | -3 | 16 | 8 | 5 |
| 4 | 230 | 6 | 28 | 12 | 7 |
| 5 | 420 | 18 | 55 | 20 | 10 |
| 6 | 720 | -14 | 90 | 28 | 15 |
| 7 | 1200 | 25 | 155 | 46 | 25 |
| 8 | 2150 | 95 | 260 | 70 | 40 |
| 9 | 3900 | -105 | 380 | 108 | 60 |
| 10 | 6800 | -420 | 590 | 155 | 90 |
| 11 | 12000 | 100 | 850 | 215 | 140 |
| 12 | 21000 | 1050 | 1400 | 320 | 200 |

Keep the lower edge at least 0.4 m above the local ground. Draw the next ring in gold and up to two more in turquoise in one instanced draw. Allow players to follow the ring route from the Targets tab or the in-flight selector.

## Rendering

Keep the low preset light. On textured tiers respond to rainfall with darker ground and reduced roughness. Vary tree proportions and canopy lighting without extra geometry or downloads. Use moving sunlight and wind, keeping foliage shading cheap at distance. Give land effects an expanding dust front and glowing streaks with tiered counts, sharing buffers and limiting fill cost. Keep water effects separate. Preserve individual settings and adaptive resolution.

| Preset | Adaptive pixel cap (MP) |
| --- | ---: |
| Low | 1 |
| Medium | 1.8 |
| High | 3.2 |
| Ultra | 8.3 |

Fade the dust front within 1.35 s. Vary canopy width from 82% to 118% consistently at all viewing distances.

## Delivery

Build gzip companions for the two terrain buffers and the scenery, vegetation and course GLBs. A supporting browser streams decompression and falls back to the ordinary asset when needed. Use the same source assets in development. Re-encode vegetation texture data as WebP at quality 88 with glTF Transform. Preserve movement weights, geometry, alpha cutouts and mesh names.

Preserve explicit scale choices and allow disabling adaptive resolution. Limit menu rendering to 24 frames per second. Generate surface wear locally.

## Changelog

- 2026-12-15 - Retained the ring course, rewards and shared island presentation.

- 2026-12-14 · Initial gameplay, art and performance criteria.
