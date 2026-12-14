# Wind Pass range presentation

**Stage 1 · Implemented · 15 December 2026**

Owners: `src/game/app.ts`, `src/render/camera`, `src/render/missile`, `assets-src/blender`, `src/ui`, `scripts/round-check.mjs`.

## Baseline audit

On Chrome 158 at 1280 × 720, stock 1f06c46, Distance Run, factory profile, Space, hands off. Two rings, 73 m, $15. Retry restored READY and 0/12. Evidence names refer to the baseline capture set. Ordered by gameplay visibility, with implementation risk and added GPU cost estimated before edits.

| Rank | Evidence and owner | Impact | Risk | Cost |
|---|---|---|---|---|
| 1 | At 39 m the powered body has a dark back with effectively no trail. The first puff is a horizontal white plate. `render/effects`, `missile/exhaust-flame` | High | Medium | Medium |
| 2 | Whiteout hides the shape of the 73 m impact, followed by a centred report over the entire smoke column. `impact-billows`, `ui/screens` | High | Medium | Low |
| 3 | Both menu and pad show a flat ivory tube and dark blocky cart on barely grounded wheels. Shared palette and broad shadows. `missile/vehicle-models`, Blender art | High | Medium | Low |
| 4 | Uniform concrete, a clean yellow rim and little sense of human scale. No close working props. `sky-water-pad`, apron art | High | Low | Low |
| 5 | Smooth pastel ridges, a very pale sky, and repeated clumps in empty turf at pad/flight. `render/environment` | High | Medium | Medium |
| 6 | Distance sound has no listener pose, sandbox lacks the same events. Only a master mix. `game/run-audio` | High | Medium | CPU only |
| 7 | Large opaque status blocks, two rows of centred counters and cryptic dual dollar values. Motion preference only consulted implicitly. `ui/hud`, `camera` | Medium | Low | Low |

## Direction and reference board

Keep the island and its scale. Low sun from the side, cool sky fill, air between ridges, weathered mineral grey, evergreen, ivory enamel, dark rubber and graphite. Use orange for local wear-resistant markings and warm transients. UI uses quiet charcoal, off-white and existing amber. Follow the original chase camera and leave the centre readable. All links below are visual study only. No third-party artwork is redistributed.

| Study | Image reference | Apply |
|---|---|---|
| Horizon | [Kloofendal broken cloud](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Cool broad skylight and warm edge light |
| Ground | [Grass and exposed rock](https://polyhaven.com/a/aerial_grass_rock), [industrial concrete](https://polyhaven.com/a/concrete_floor_02) | Break up grass fields and vary the seams, preserve quiet slab centres |
| Silhouette and plume | [NASA, Artemis I photograph on p. 9](https://www.nasa.gov/wp-content/uploads/2026/01/a2-reference-guide-012825.pdf#page=9), [illuminated plume](https://science.nasa.gov/image-article/apod-2026-march-19-launch-plume-spacex-jellyfish/) | Bright painted mass, focused warm core, softer backlit edge and broken smoke |
| Framing | [Flight Simulator gallery](https://www.xbox.com/en-US/games/microsoft-flight-simulator-2024) | Reserve visual space in the middle. Keep instruments near the edges |

## Constraints and verification

- Retain the fixed step, swept contact, event and save paths. Cosmetic geometry has no collider or score hook. A stock unsteered run should give the same result at 30, 60 and 120 simulated render frames/s.
- Keep Three 0.187.0, native TSL, linear lighting, one ACES/sRGB output. Display is SDR. Use the existing selective bloom path. No separate composer. [Colour pipeline](https://threejs.org/manual/pages/color-management.html) · [WebGPU and fallback](https://threejs.org/manual/pages/webgpurenderer).
- Author decorative worksite clusters at human scale. Keep 6 m around the centre and the forward route clear. Blend 0.2–0.85 roughness by material. Use original paint bands, bevels, markings and tyre details. Ground the stationary assembly without a permanent shadow of the flying object. Cull distant dressing. Skip the cart and yard shadow draws once the whole pad is more than 28 m behind the camera. Restore immediately in reverse and replay views.
- At launch and impact add reversible view offsets for up to 0.48 s, strongest near the event, below 0.6° at all times. Suppress with Reduced motion or the OS preference. Use Wide as the default replay camera in either case. Keep HUD and physics independent. Respect camera overrides.
- Allow full HUD controls, ring streaks, results and keyboard focus at desktop and compact sizes. Keep numeric feedback clear and move the result summary away from the central smoke.
- Capture unaltered UI plus reproducible pad, close, reverse, ignition, flight, trail, impact, residual and retry states. Separate uninstrumented gameplay from recorded frames and frame pacing. Report actual buffer, adapter, median/p95 frame intervals and resource counts at fixed resolution. Use existing gameplay events exclusively.

## Review pass

The first render exposed three issues. Heavy concrete lines and banded ridges were softened. Wide matching station silhouettes were offset for asymmetry. The second powered light forced shader variants when the flame entered or left view, coincident with long launch stalls. Reuse one bounded point light, precompile scene and dormant effects once behind the loader, and keep the first 0.72 s of the Distance Run display attached in both replay and live play. Preserve the existing simulation events.

Keep High tree density and shadows with full tree geometry within 148 m. Use 260 m on Ultra. Leave expensive screen-space occlusion available as an explicit override and on Ultra. Split in-flight bonuses into ring earnings and base earnings before payment, then label the single final award. On wide screens align the compact results card to the right side. Keep focus available inside the report.

In the next comparison, the grass was too dark from above, the mobile result panel needed separation from the controls and the Medium shadow pass kept submitting the yard after the flight had left it behind. Soften near grass, move the mobile result panel to the bottom, and use a conservative camera test to skip all pad draws once its full shadow footprint is out of view. Reverse shots restore the cart and yard immediately.

See [playback commands, build checks, sources, timings and limitations](../research/range-review.md).

## Changelog

- 2026-12-15 · Integrated the art, audio, effects, accessibility and renderer changes and ran the two playback suites.
- 2026-12-15 · Audited the stock build and defined the coordinated presentation pass.
