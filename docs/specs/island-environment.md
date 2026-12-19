# Environment — Island (Stage 1)

| Field       | Value                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| Status      | implemented                                                                                                                |
| Stage       | 1                                                                                                                          |
| Depends on  | [architecture](architecture.md), [tech-stack](tech-stack.md), [renderer](renderer.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/game/perf{,.test}.ts`, `src/config/environment.ts`, `src/sim/world/**`, `src/render/environment/**`, `src/render/materials/**`. Distance Run uses `distance-world.ts`, `distance-relief.ts`, `island-environment.ts`, `src/game/load-distance-world.ts`, their tests, `src/game/distance-relief.worker.ts`, `src/game/island-01.asset.test.ts` and `src/game/app.ts`, `src/sim/world/{distance-world,target-course,target-course.test}.ts`, `src/sim/world/course-roads.ts`, `src/render/environment/{civilian-scenery,civilian-plots,sky-weather,weather-effects}.ts` |

## 1. Purpose

Stage 1 uses one Blender-authored island with a procedural fallback. The authored area spans
10 km per side in the menu and 40 km per side in Distance Run. In each view, the rendered
terrain and collision queries share the same height samples and map coordinates. The
sky, lighting, sea and fog use the same assets and settings in both modes.

## 2. Behaviour

### 2.1 Heightfield (sim, `src/sim/world`)

> **Source of the shape (since 2026-12-09):** the island is designed in Blender and loaded from a height map — see [terrain-authoring](terrain-authoring.md). The procedural generator below is the **fallback** when the asset can't be loaded (and is used in tests). Both produce the same `Heightfield` type.


1. The map is a square centred on the origin, `halfExtentM` on each side → side `2·halfExtentM`.
2. It is sampled on a regular grid of `cellsPerSide × cellsPerSide` cells, i.e. `(cellsPerSide+1)²` vertices.
   Vertex `(i, j)` lies at `x = −halfExtentM + i·cellSizeM`, `z = −halfExtentM + j·cellSizeM`;
   heights are stored row-major: `heights[j·(cellsPerSide+1) + i]`.
3. Generation is **deterministic** for a given `(config, seed)`: same input → bit-identical `heights`.
   Noise is a local 2D gradient (Perlin-style) noise with a permutation table shuffled by `core/math createRng(seed)`.
   No `Math.random`. Preserve the gradient values at negative coordinates and wrapped
   permutation boundaries when optimising the one-time Distance Run generation.
   For regular grids, reuse lattice indices and fade weights along each axis. Results must
   match the scalar sampler at the same coordinates, including the last grid vertex.
4. Height at a vertex, with `d` = distance from origin:
   1. `hills = clamp((fbm(x, z) − 0.5) · hillContrast + 0.5, 0, 1)`; fbm in [0, 1] (octaves, wavelength, persistence, lacunarity from config). Coast noise uses a second noise (seed XOR salt, 3 octaves).
   2. `land = landBaseM + hillHeightM · hills^hillExponent`.
   3. Coast: `dCoast = d · (1 + coastNoiseAmp · (coastNoise(x,z) − 0.5)·2)`; `mask = 1 − smoothstep(islandInnerRadiusM, islandOuterRadiusM, dCoast)`.
   4. `h = lerp(seaFloorM, land, mask)`.
   5. Launch pad: `r0 = flatRadiusM + cellSizeM·√2` (one cell diagonal, so bilinear sampling is exactly flat within `flatRadiusM`); `w = 1 − smoothstep(r0, r0 + blendM, distance to pad centre)`; `h = lerp(h, padHeightM, w)`.
5. Island 01 uses **bilinear** interpolation of the four surrounding grid vertices for `groundHeightAt(x, z)`.
   Exactly returns the stored height at grid points.
   Coast guarantee: `outerRadiusM / (1 − coastNoiseAmp) < halfExtentM`, so all map edges are sea.
6. Outside the map, `x` and `z` are **clamped** to `[−halfExtentM, +halfExtentM]` → edge height (which is sea floor).
7. `seaLevel` is constant (`seaLevelM`). Water is an analytic plane; the sim checks `y < seaLevel` itself.

### 2.2 Rendering (`src/render/environment`)

1. **Terrain mesh** built from the same heightfield by a pure function (`buildTerrainGeometryData`):
   non-indexed triangles (flat shading), 2 triangles per cell, diagonal from `(i,j)` to `(i+1,j+1)`.
   The shipped Blender map is drawn in chunks with per-chunk LOD ([terrain-lod](terrain-lod.md)); this whole-map builder takes an explicit stride (every Nth grid vertex).
   At stride 1 the mesh vertices equal the heightfield exactly.
2. **Face colour** (per triangle, flat): from the triangle's mean height `h` (relative to sea level) and its face
   normal `ny` (slope), first match wins:
   `h < 0` → seabed · `h < sandMaxM` → sand · `h ≥ snowMinM` → snow · `ny < rockSlopeNy` or `h ≥ rockMinM` → rock · else grass.
   A deterministic per-face brightness jitter (± `colorJitter`) breaks up large flat areas.
3. **Water**: a horizontal plane at `seaLevelM` that follows the focus point (camera/missile) in XZ so it always
   reaches the fog distance. `animated` quality: waves, depth colour and shore foam — see [ocean](ocean.md); `flat`: plain colour.
4. **Sky**: `physical` → Three `SkyMesh` (Preetham) with a moving sun, using the config for noon. `gradient` → `scene.background` = fog colour. [Daylight and weather](sky-weather.md) govern live changes.
5. **Lights**: one `DirectionalLight` (sun) whose daylight baseline is `sunElevationDeg/sunAzimuthDeg`, plus one
   `HemisphereLight`. When shadows are enabled the sun's shadow camera (orthographic, range per §8.1) follows the focus point.
6. **Fog**: linear `Fog(hazeColor, viewDistance·fogNearFraction, viewDistance)` on low; aerial haze on medium/high — see [atmosphere](atmosphere.md). View distance comes from the graphics tier. Sun colour also comes from [atmosphere](atmosphere.md). Trees/rocks: [scatter](scatter.md); grass and bushes: [vegetation](vegetation.md) (one shared vegetation GLB, loaded once,
   disposed with the environment).
7. **Launch pad marker**. Keep the 22 m disc at the existing height. Use one 96-segment mesh with
   a 512² sRGB concrete surface, weathered amber rim, off-white bay corners, repair joints,
   aggregate and local wheel wear. Pack roughness in the linear alpha channel. Tile a separate
   256² linear normal map at 4.4 m per repeat. Use mipmaps and anisotropy and dispose both
   textures with the material. At the closest normal camera distance the control joints
   should stay narrow. Limit the contrast of the filtered 86 mm joint texel to 25%
   on average. Paint lies on the receiver itself so no floating overlay can
   separate from it. Wet weather darkens concrete and lowers roughness. No moving shadow is baked.
8. All materials come from `src/render/materials` (shared palette + factory). `dispose()` frees every geometry/material.

### 2.3 Distance Run extent

On authored Island 01, shape two offset mountain passes through the middle stretch. Give low flights room to steer between rocky shoulders and high flights room to climb over them. Use the same triangle grid for rendering and contact. Blend the terrain around urban and rural foundations and link roads without changing their elevations. See `src/sim/world/settled-terrain.ts` and the city site tests.

For [the course](target-course.md), soften the slopes under the open roads on
the derived grid only. Keep the base and its entrance level at their existing
elevation. Preserve the other sites, shoreline, original hills outside the
roads and the protected pad. At the closer first site use the pad elevation to
match the flat vertices shared with the apron. Follow the broad changes in
elevation along the ridge road, smoothing short bumps between the starting
site and the climb to the gate. Blend both shoulders back into the hills.

Use the same Island 01 data at four times the horizontal span in Distance Run. The authored
10 km square becomes a 40 km square with 40 m cells. The launch point moves from (0, 2,600)
to (0, 10,400) in XZ. Preserve sea level, the 12 m pad height,
80 m pad clearance, marker and model dimensions. Apply the same horizontal multiplier to the
procedural fallback. Keep Island 01's original elevations unchanged.

Build one derived array of 1,001² heights for the authored Distance Run island in a
[startup worker](terrain-authoring.md#21-background-distance-run-relief). Reuse the source
erosion masks. Sample the original Blender hills at their old distances relative to the pad,
preserving the western shoulder, the saddle and the northern ridge in the first 5 km.
Feather this local relief into the wider island. Preserve a level pad plus a cell diagonal.
Keep the large island's mountain ranges and add smaller, deterministic ridges and folds inland
using the existing terrain noise. Fade them beside the shore and soften them along flow channels.
Form a 14.8 km coast around the 12 km route with 30 m deep water beyond the shelf. Never generate hills per frame.
Measure the one-time generation separately from the frame budget. Aim for less than 25 ms
on the local machine after warm-up and keep the extra height storage under 4 MiB.

Use [triangle sampling](terrain-authoring.md#31-height-sampling) for Distance Run collisions,
camera clearance and placements. Use the same field for the active [terrain meshes](terrain-lod.md).
Keep the same grid resolution, shaders, instance limits and one active terrain group. Switch the
existing environment in place and reuse sky, lighting, water, paint, vegetation models and instance
buffers. Move the pad marker and update the water depth coordinate conversion. In Distance Run follow the displayed
position with the sky box so the scaled pad and far end of the island stay inside it. Remove these
transforms on return to the menu.

Reset cached tree tiles, grass cells and riverbed stone placements when the world changes. Keep
the same local spacing, view ranges, instance limits and streaming budgets as the menu. No map-wide
scatter pass or second draw of the island. Re-selecting the active world does nothing.

## 3. Parameters

Mirrored in `src/config/environment.ts` (`ENVIRONMENT_CONFIG`).

| Name                                 | Value       | Unit  | Range          | Notes                                                 |
| ------------------------------------ | ----------- | ----- | -------------- | ----------------------------------------------------- |
| seed                                 | 20261209    | —     | any uint32     | default world seed                                    |
| halfExtentM                          | 1000        | m     | 500–2000       | 2 km × 2 km = 4 km²                                   |
| cellsPerSide                         | 200         | cells | divisible by 4 | 10 m cells, 40 401 vertices                           |
| seaLevelM                            | 0           | m     | —              |                                                       |
| seaFloorM                            | −30         | m     | −100…−5        | height far from island                                |
| landBaseM                            | 3           | m     | 0–10           | coastal plain above sea                               |
| hillHeightM                          | 220         | m     | 50–400         | max hill amplitude                                    |
| hillExponent                         | 1.6         | —     | 1–3            | >1 = flatter lowlands, sharper peaks                  |
| hillContrast                         | 2.2         | —     | 1–4            | stretches fBm (clusters near 0.5) before the exponent |
| noise.octaves                        | 5           | —     | 1–8            |                                                       |
| noise.baseWavelengthM                | 900         | m     | 200–2000       | largest feature size                                  |
| noise.persistence                    | 0.5         | —     | 0.3–0.7        | amplitude falloff/octave                              |
| noise.lacunarity                     | 2.0         | —     | 1.8–2.5        | frequency gain/octave                                 |
| island.innerRadiusM                  | 480         | m     | —              | full land inside                                      |
| island.outerRadiusM                  | 740         | m     | < halfExtentM  | open sea outside                                      |
| island.coastNoiseAmp                 | 0.25        | —     | 0–0.5          | coastline irregularity                                |
| island.coastWavelengthM              | 450         | m     | —              |                                                       |
| launchPad.centerX / centerZ          | 0 / 0       | m     | —              |                                                       |
| launchPad.flatRadiusM                | 60          | m     | ≥ 30           | exactly flat inside                                   |
| launchPad.blendM                     | 120         | m     | —              | smooth blend to terrain                               |
| launchPad.heightM                    | 8           | m     | > seaLevel     | pad elevation                                         |
| launchPad.markerRadiusM              | 22          | m     | < flatRadiusM  | visual disc                                           |
| launchPad.markerLiftM                | 0.15        | m     | —              | avoids z-fighting                                     |
| style.sandMaxM                       | 4           | m     | —              | above sea level                                       |
| style.rockSlopeNy                    | 0.78        | —     | 0–1            | face normal Y below → rock (~39°)                     |
| style.rockMinM                       | 125         | m     | —              |                                                       |
| style.snowMinM                       | 160         | m     | —              |                                                       |
| style.colorJitter                    | 0.06        | —     | 0–0.2          | per-face brightness ±                                 |
| lighting.sunElevationDeg             | 28          | deg   | 5–90           |                                                       |
| lighting.sunAzimuthDeg               | 128         | deg   | 0–360          | from +Z towards +X                                    |
| lighting.sunIntensity                | 4.1         | —     | —              |                                                       |
| lighting.hemiIntensity               | 0.82        | —     | —              | supplemented by the sky probe                         |
| lighting.shadowHalfSizeM             | 250         | m     | —              | shadow frustum half-size around focus                 |
| lighting.sunDistanceM                | 1500        | m     | —              | light placed this far from focus along sun dir        |
| lighting.shadowReceiverMarginM       | 100         | m     | —              | allowance above ground for objects receiving shadows |
| lighting.shadowBias                  | −0.000035   | —     | —              | maximum depth bias at long range                      |
| lighting.shadowNormalBiasM           | 0.16        | m     | —              | scales with texel size                                |
| fog.color                            | 0xa9c4dc    | rgb   | —              | also gradient sky colour                              |
| fog.nearFraction                     | 0.35        | —     | 0–1            | × view distance                                       |
| water.planeSizeFactor                | 2.2         | —     | ≥ 2            | plane side = factor × view distance                   |
| sky.scaleM                           | 100000      | m     | —              | SkyMesh box size (drawn at far plane)                 |
| sky.turbidity / rayleigh             | 2.5 / 1.2   | —     | —              | SkyMesh uniforms                                      |
| sky.mieCoefficient / mieDirectionalG | 0.005 / 0.8 | —     | —              | SkyMesh uniforms                                      |

Triangle budgets (terrain only): 200 render cells = 80 000, 100 = 20 000, 50 = 5 000 — within the ≤ 100–150k frame budget.

## 4. Interfaces

- `createIslandWorld(config = ENVIRONMENT_CONFIG, seed = config.seed): IslandWorld`
  - `IslandWorld = WorldQuery & { heightfield: Heightfield; launchPad: LaunchPad; masks: TerrainMasks | null }` (masks: [terrain-erosion](terrain-erosion.md); null for the procedural island)
- `createDistanceWorld(world: IslandWorld): IslandWorld` returns a scaled view of the same island.
- `generateHeightfield(config, seed): Heightfield`, `sampleHeightBilinear(hf, x, z): number`, `createNoise2D(seed)`.
- `Heightfield { cellsPerSide, verticesPerSide, cellSizeM, halfExtentM, heights: Float32Array, interpolation?: 'bilinear' | 'triangles' }`.
- Render: `createIslandEnvironment(scene, world, graphics): IslandEnvironment`
  - `{ root: Group, sun: DirectionalLight, updateSky(timeOfDay, weather, deltaSeconds), update(focus: {x,y,z}): void, setWorld(world): void, setQuality(graphics): void, dispose(): void }`
  - `setWorld` accepts alternate horizontal scales of the same height and mask data.
- Render pure helper: `buildTerrainGeometryData(hf, { stride, seaLevelM, style, palette })`.

## 5. Rendering / Assets

No external assets. Colours: `src/render/materials/palette.ts`. Materials: node materials from `three/webgpu`
(work on both WebGPU and WebGL2 backends). `WaterMesh` addon is **not** used yet (needs a normal-map asset and a
reflection pass — too expensive for mobile low).

## 6. Out of scope (this stage)

Chunked/CDLOD terrain, props/trees/buildings, real reflections/refraction, Gerstner/FFT ocean, underwater rendering,
volumetric clouds, night, terrain textures.

## 7. Acceptance criteria

- [x] Restore recognisable authored heights near the pad, with peaks above 300 m within 3 km
  and 600 m within 5 km. Check relief away from the start, shoreline continuity, career
  runs, repeatability, mesh contact and [before/after timings](graphics-settings.md#84-distance-run-relief-comparison).
- [x] Switching between the menu and workshop or changing quality reuses the scene, aligns the pad, depth and sky, and restores Island 01.

- [x] Same seed → identical heightfield; different seed → different heightfield.
- [x] Island 01 returns stored heights at grid points and bilinear values between them.
- [x] Outside the map, `groundHeightAt` returns the clamped edge height.
- [x] Launch area: every point within `flatRadiusM` of the pad centre is at `heightM` (±0.01 m).
- [x] Sea exists (some heights < seaLevel, all map edges under water) and hills exist (max > seaLevel + 80 m).
- [x] Terrain geometry: vertex count = (cellsPerSide/stride)² · 6; at stride 1 vertex Y equals the heightfield.
- [x] Terrain triangles ≤ 80k on high, ≤ 5k on low.
- [ ] Visual check: island, sea, sky, fog and pad visible on WebGPU and `?webgl=1`.

## 8. Open questions

- `groundHeightAt` is bilinear, the mesh uses 2 triangles per cell: they differ inside a cell by at most
  `|h00 + h11 − h10 − h01| / 4` (typically < 1 m at 10 m cells). If visible clipping appears, switch the query to
  triangle (barycentric) interpolation matching the mesh diagonal. At strides 2/4 the visual mesh is coarser than collision.

### 8.1 Long-range sun & skylight
Keep one orthographic sun map following the focus. Half width by shadow option off/low/high/ultra =
250/250/380/540 m, High and Ultra with tree casters. The pad uses 4× orthographic zoom
inside 24 m, easing to the full range at 210 m. Scale both biases by inverse zoom. Snap
the projection in light space to whole shadow texels without changing the sun direction or
the actual focus. Keep altitude culling conservative using the full unzoomed frustum.
Test whole-texel displacements on the large island, reversible changes, launch paint,
map colour spaces, wet response and cleanup in `lighting.test.ts` and `apron.test.ts`.

**High-altitude shadow updates (implemented).** Keep the full shadow update rate while any
receiver could be in the sun camera. The lowest corner of its box sits below the focus by
`sunDistanceM × sin(elevation) + halfWidth × cos(elevation)` metres. Pause map updates only
when that corner clears the highest terrain sample, sea or pad in the active world by over
100 m. This covers trees, the launcher, waves and bias. The airborne model only casts
shadows. Revisit the bound if airborne models begin receiving shadows.

Keep the light direction and map allocation stable. While paused, suppress existing shadow
contributions so a frozen map cannot mark the ground. Recheck immediately on descent, world
switch and shadow preset changes. Moving casters, wind and streamed geometry must keep their
normal per-frame updates anywhere in range, including with a stationary camera.

Owners include `src/config/environment.ts`, `src/render/environment/lighting.ts`,
`island-environment.ts`, their tests and the active [terrain bound](terrain-lod.md).

Historical measurements at the previous 38° sun elevation gave these first whole metres of
focus height where updates paused. See the formula above for the current moving sun.

| Mode | Highest terrain (m) | Medium (m) | High (m) | Ultra (m) |
|---|---:|---:|---:|---:|
| Island 01 | 769.57 | 1,991 | 2,093 | 2,219 |
| Distance Run | 1,057.49 | 2,278 | 2,381 | 2,507 |

The Node check loaded both grids and counted frames with `autoUpdate || needsUpdate`
after calling `follow` 100 times at each height. Both modes on all three shadow presets
requested 100 updates at 550 m, zero at 3,000 m and 100 on return to 550 m. These counts
describe the renderer flags. Actual GPU time depends on the scene and device.

### Distance Run relief checks, 2026-12-13

The local copy of the Blender heights uses a 5.3 km radius with a smooth blend to 7.1 km.
The original flat pad has an extra cell diagonal of clearance and two cells of transition.
Outside the launch valley the two terrain noise wavelengths are 2,600 and 820 m.
Height gain tapers between 6 and 36 m above sea level. The original island and the new course
both have 388,650 land vertices, with matching seabed and mixed water/land cell heights.

| Highest vertex within 45° of the forward direction | 1 km | 3 km | 5 km |
|---|---|---|---|
| Island 01, original 10 m grid | 80 m | 413 m | 764 m |
| Distance Run before | 12 m | 23 m | 67 m |
| Distance Run after | 53 m | 387 m | 746 m |

The median inland slope rose from 0.82° to 8.51° using central differences. The earlier
200 m grid cannot retain every small fold in the original 10 m grid. The 20° starter replay
travelled 73 m and the all-upgrades replay travelled 40,339 m. Terrain contact determines
the final distance, so routes over the new ridges can finish earlier.

The new height array uses 4,008,004 bytes (3.82 MiB). The original flat course shared Island 01's
heights and had negligible setup cost. In a local Node 24.22.3 check, timed after decoding
the shipped island and masks, ten warm calls to `createDistanceWorld` had a median of
20.19 ms after optimisation versus 41.56 ms in the initial relief implementation. A cold
call took 33.46 ms. Generation overlaps resource loading and never runs in the frame loop.
Both relief builds produced the same height array checksum.

## 12 km course

Move the terrain benchmarks with the pad and reserve the inner 900 m of the fortress plateau for models. Feather back into Island 01 by 1,020 m. Shape a separate Distance Run shoreline of at most 15 km north to south and about 11 km across. Reserve ocean past either end of the course. Update the depth texture when the world changes. Keep the menu island intact. Test terrain detail at the reduced grid spacing.

## Changelog

- 2026-12-19 — Added passes 5,040 m and 8,480 m ahead, centred 300 m east and 285 m west. Checked a 150 m corridor below 460 m elevation over 720 m in each pass. Verified the original skyline before landscaping, the final course peaks and apron, settlement edges and terrain contact. See [terrain detail](terrain-lod.md).

- 2026-12-18 — Verified the smaller physical shoreline, remote plots, airport ground and updated water depth on world switches.

- 2026-12-18 — Move the terrain benchmarks with the pad and reserve the inner 900 m of the fortress plateau for models.

- 2026-12-18 — Scaled the Distance Run grid to 67.5 km across and moved the benchmark views with the pad. Verified unchanged shorelines, pad height, terrain sampling and resource reuse.
- 2026-12-15 — Implemented the apron in `src/render/environment/apron.ts` and the stabilized shadow projection in `lighting.ts`. Checked the material and reverse views on WebGPU and WebGL2.
- 2026-12-15 — Specified stable near-pad shadows, lower sunlight and a single weathered apron material.
- 2026-12-13 — Added [civilian settlements](civilian-scenery.md) to Distance Run and [sky options](sky-weather.md) to both modes.
- 2026-12-13 — implemented weather and time of day shared by both islands. Shadow bounds use current elevation.
- 2026-12-13 — Blended the two roads into the island hills and matched the 350 m site to the apron. Verified the gate and original Island 01 elevations.
- 2026-12-13 — Levelled the new first prop site and verified the adjacent grade
  leaves it flat while preserving the launch apron and Island 01 terrain.
- 2026-12-13 — Graded the [course](target-course.md) after the relief worker returns. Tested both traffic loops, the runway, site heights and untouched Island 01 data against Island 01.
- 2026-12-13 — Specified local grading, two road circuits and scenery clearances
  in the [Distance Run course](target-course.md). Preserve the original Island 01 grid.
- 2026-12-13 — Added a terrain worker for the wider course. Island 01 retains its original grid and both worlds reuse the erosion masks.
- 2026-12-13 — Suspended sun map refresh outside receiver range and verified the boundary
  against Three's shadow camera projection, live settings, mode changes and descent.
- 2026-12-13 — Specified high-altitude sun map suspension and immediate restoration.
- 2026-12-13 — Restored nearby hills and ridges, verified the remaining island, protected shorelines and measured warm setup time.
- 2026-12-13 — Specified Distance Run ridge restoration with one derived height grid and shared water and erosion data.
- 2026-12-12 — Implemented `createDistanceWorld` and `setWorld`. Tests check both data sources,
  shared buffers, scaled vegetation, the sky beyond 50 km and a round trip through graphics presets.
- 2026-12-12 — Specified a shared 20× horizontal island for Distance Run and reversible scene switching.
- 2026-12-12 — verified the longer-range lighting rig in WebGPU and forced WebGL2 production previews.
- 2026-12-12 — specified longer-range shadow coverage and atmospheric skylight.

- 2026-12-09 — created; implemented (heightfield, world query, terrain/water/sky/lights/fog/pad rendering).
- 2026-12-09 — tuned after implementation: added `hillContrast`, island radii 480/740 m & coast amp 0.25 (edges guaranteed sea), rock 125 m / snow 160 m, pad flat zone grown by one cell diagonal, sky + shadow parameters; water animates via TSL `time` (no timeS arg).
- 2026-12-09 — terrain shape now authored in Blender ([terrain-authoring](terrain-authoring.md)); procedural generator kept as fallback; tiers use `terrainRenderCells` + derived stride instead of a fixed `terrainStride`; `IslandWorld.source` added.
- 2026-12-11 — water, fog colour/haze and sun colour now specified in [ocean](ocean.md) and [atmosphere](atmosphere.md); scatter in [scatter](scatter.md). `fog.color` is superseded by `ATMOSPHERE_CONFIG.hazeColor` (0xb4cde4) for fog and background.
- 2026-12-12: 10 km map — shadowHalfSizeM 250, sunDistanceM 1500, low-tier style rock 480 m / snow 620 m; terrain is chunked LOD (terrain-lod.md).
- 2026-12-12 — `IslandWorld.masks` (erosion surface masks, [terrain-erosion](terrain-erosion.md)).
- 2026-12-12 — ground-cover layer (grass, bushes) and the shared vegetation model loader ([vegetation](vegetation.md)); terrain anti-tiling flag passed to the material.
