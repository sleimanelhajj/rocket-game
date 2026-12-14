# Highland Drive and sky rings

**Stage 1 · Implemented · 14 December 2026**

## Highland Drive

Choose Drive from the main menu for a separate timed 4×4 loop on the Distance Run island. Keep Play and Distance Run independent. Drive uses a dedicated input state, the shared terrain, weather, renderer and camera. The vehicle and driving module load only on entry. Provide a return path on load failure and dispose resources on exit.

- Model an original utility wagon in Blender with a spare tyre, cargo rack, window trim, wheel arches, lighting details and four independently rolling wheels. Ship the script and a GLB with no external textures. Use a warm body colour for contrast against the valley.
- Follow the wind farm road, then return on a paved loop through open ground. Each gate is a target. Pass all 12 in sequence and cross the finish to record a best time locally. Start the clock on motion, support free exploration, and offer reset, pause, restart and a direct switch to flight.
- Arcade controls at 60 Hz. W/S or arrows to accelerate and brake/reverse, A/D or arrows to steer, Space for the handbrake, R for recovery, Escape to pause. Provide independent touch buttons. Cap forward speed at 36 m/s on the road and 16 m/s off road. Ground the chassis on the height field. Prevent driving into deep water. Recover at the last valid checkpoint with a time penalty. Pause on loss of focus.
- Wind Pass is a 3.7 km circuit. Use distance to the line segments between road samples, including the closing segment. The 8 m half width has 2 m of shoulder tolerance for driving. Keep vegetation 16 m from the centre line. Detect a checkpoint within 12 m, award a 3 s penalty for recovery after starting, and return to the last gate if the car enters water or leaves the 1,750 m play area. Reverse speed is 9 m/s. Store the best time under `highland:wind-pass:1`.
- Acceptance checks cover navigation, wheel assets, steering, road and grass speed, gate order, pause, recovery, finish and restart. Verify the course against shipped terrain.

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

| Preset | Adaptive pixel cap (MP) | Streaks per impact | Tyre spray pairs/s at full rate |
| --- | ---: | ---: | ---: |
| Low | 1 | 0 | 0 |
| Medium | 1.8 | 10 | 8 |
| High | 3.2 | 22 | 14 |
| Ultra | 8.3 | 36 | 21 |

Limit tyre spray to 44 live particles. Fade the dust front within 1.35 s. Vary canopy width from 82% to 118% consistently at all viewing distances.

## Delivery

Build gzip companions for the two terrain buffers and the scenery, vegetation, course and 4×4 GLBs. A supporting browser streams decompression and falls back to the ordinary asset when needed. Use the same source assets in development. Re-encode vegetation texture data as WebP at quality 88 with glTF Transform. Preserve movement weights, geometry, alpha cutouts and mesh names.

Preserve explicit scale choices and allow disabling adaptive resolution. Limit menu rendering to 24 frames per second. Generate surface wear locally. The driving engine and checkpoint chime respect master volume.

## Changelog

- 2026-12-14 · Initial gameplay, art and performance criteria.
