# Sky ring rendering

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Sky rings](sky-rings.md), [Renderer](renderer.md) |
| Owner files | `src/render/environment/{sky-rings,sky-rings.test}.ts` |

## Purpose and behaviour

Guide players along the optional $10 ring route to each target. Draw only the next three rings. Keep the nearest one prominent while letting the player see the flight path through its centre.

1. Project the current horizontal position relative to the route origin onto its unit direction. Skip every ring whose along distance is at or behind this projection, including missed rings.
2. Centre each upright hoop at its recorded world position, normal to the route. Match its luminous centreline to the scoring radius in metres. Render from either side.
3. Hide the hoops when there is no route or none ahead. Recompute the visible set on reverse replay seeks and route changes. Draw no flash on passage.

## Parameters and assets

Use a shared open annulus with 96 radial segments. The amber band spans 0.96–1.04 radii with a pale gold core from 0.99 to 1.01. Fade its glow to transparent at 0.88 and 1.12 radii. Use amber #ff980d, gold #ffca28 and warm white #fff8ce. Place 12 warm white ticks every 30° outside the band from 1.05 radii. Extend the four cardinal ticks to 1.16 radii over 6°, and the other eight to 1.12 radii over 2°. Use full opacity for the leader and 50% for the two previews. Use two instanced draws at most. Depth test against the rocket, scenery and interceptor. Disable depth writes, fog, tone mapping and shadows. No external assets, lights or screen overlays.

## Interface and limits

`createRingView(scene)` returns `update(route, position)` and `dispose()`. The simulation supplies an immutable SkyRoute or undefined. Avoid matrix uploads while the route and leading ring stay unchanged. Rendering never awards money, tests hits, changes the HUD or writes campaign state.

## Acceptance

- [x] Check placement, scale, orientation, maximum count and replay traversal.
- [x] Check the open aperture, colour and opacity profile, depth policy and shared geometry.
- [x] Hide inactive and finished routes and release instance, geometry and material resources.

## Changelog

- 2026-12-19 — Implemented the shared hoop geometry. Verified sightline, colour, depth policy, route traversal, replay seeks and disposal in Vitest.
- 2026-12-19 — Specified optional gold flight hoops and position-based replay visibility.
