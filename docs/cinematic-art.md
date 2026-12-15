# Ground plume art direction

The first flash leaves a few yellow-white tips inside orange folds. The outside cools into dark curls while the low dust skirt spreads over the ground. Higher lobes shear downwind. Once the glow recedes, holes open between the folds and the surface mark becomes visible. All of this runs on the existing effect clock.

## Texture and motion

The artwork comes from this project's [original volume bake](../assets-src/textures/impact/bake.mjs). The 16 × 16 sheet contains four clips of 64 frames. Each 224 × 224 cell stores coverage in red, light in green and a glow mask in blue. The latter two channels include coverage, so transparent corners carry little weight as adjacent frames blend. A late decode waits for the next shot. The procedural fallback keeps the current shot consistent.

The [Blender manual on gas noise](https://docs.blender.org/manual/en/latest/physics/fluid/type/domain/gas/noise.html) describes adding fine moving detail while keeping the overall motion. Here the baked clip supplies the roll. Two samples of the existing turbulence tile supply broad bends and narrower vertical filaments. Each lobe uses its own elapsed time and seed. The secondary flare begins with fresh folds, even when the foreground is already dispersing.

Blender's [Principled Volume](https://docs.blender.org/manual/en/4.2/render/shader_nodes/shader/volume_principled.html) separates density, scattering and emission. The game treats the shapes and colours independently too. The shader keeps opaque, cool smoke around narrow luminous seams. Only small peaks reach the brightest part of the colour ramp. This is art-directed shading. The runtime has no fluid solver or Blender dependency.

## Light, weather and contact

[Unity's smoke lighting workflow](https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph) shows how a baked volume can respond to scene lighting. [SideFX Labs Flipbook Textures](https://www.sidefx.com/docs/houdini/nodes/out/labs--flipbook_textures-1.0.html) describes packing render passes for game playback. Here a single baked light channel preserves small shadows. A broad gradient follows the world sun across each turning lobe. The sun's linear colour and intensity tint the exposed side. Overcast skies, mist and dusk change the fill. It approximates the light response, so some fine shadows retain the orientation of the bake.

The same wind direction drives foliage, airborne curls and lingering embers. High curls move farther than the base. A wet surface suppresses the dust veil and sweep even after the rain stops. The fitted surface grid provides a local height and two slopes for each card. Its corners interpolate the distance to that plane to feather the intersection. Sharp ledges and arbitrary props still rely on depth testing.

## Rendering budget

The layer keeps one depth-tested instanced draw and the existing sheet upload, two adjacent frame samples and two noise samples. Ground fitting reuses cached vertices. A fourth four-float instance attribute carries the contact plane and local time, at most 2,304 bytes. The effect adds no texture files, lights, render targets or screen passes.

| Tier | Single plume maximum | With secondary flare | Separate glowing grains maximum |
| --- | ---: | ---: | ---: |
| Low | 64 | 96 | 0 |
| Medium | 72 | 108 | 80 |
| High | 96 | 144 | 176 |
| Ultra | 96 | 144 | 288 |

The low tier retains the core and upper rolls. Medium restores the smaller cloud folds. A quality change reuses the same animation state. The tests in [impact-weather.test.ts](../src/render/effects/impact-weather.test.ts) cover light changes, wind, ground fitting and switching quality while paused.
