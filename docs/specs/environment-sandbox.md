# Environment — Sandbox Island (Stage 1)

| Field       | Value                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| Status      | implemented                                                                                                                |
| Stage       | 1                                                                                                                          |
| Depends on  | [architecture](architecture.md), [tech-stack](tech-stack.md), [renderer](renderer.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/config/environment.ts`, `src/sim/world/**`, `src/render/environment/**`, `src/render/materials/**`. Scale switching lives in `distance-world.ts` and `sandbox-environment.ts` with matching tests. |

## 1. Purpose

Stage 1 uses one Blender-authored island with a procedural fallback. The authored area spans
10 km per side in Play and 200 km per side in Distance Run. In each mode, the rendered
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
   No `Math.random`.
4. Height at a vertex, with `d` = distance from origin:
   1. `hills = clamp((fbm(x, z) − 0.5) · hillContrast + 0.5, 0, 1)`; fbm in [0, 1] (octaves, wavelength, persistence, lacunarity from config). Coast noise uses a second noise (seed XOR salt, 3 octaves).
   2. `land = landBaseM + hillHeightM · hills^hillExponent`.
   3. Coast: `dCoast = d · (1 + coastNoiseAmp · (coastNoise(x,z) − 0.5)·2)`; `mask = 1 − smoothstep(islandInnerRadiusM, islandOuterRadiusM, dCoast)`.
   4. `h = lerp(seaFloorM, land, mask)`.
   5. Launch pad: `r0 = flatRadiusM + cellSizeM·√2` (one cell diagonal, so bilinear sampling is exactly flat within `flatRadiusM`); `w = 1 − smoothstep(r0, r0 + blendM, distance to pad centre)`; `h = lerp(h, padHeightM, w)`.
5. `groundHeightAt(x, z)` = **bilinear** interpolation of the 4 surrounding grid vertices.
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
4. **Sky**: `physical` → three `SkyMesh` (Preetham) with sun position from config; `gradient` → `scene.background` = fog colour.
5. **Lights**: one `DirectionalLight` (sun) whose direction is from `sunElevationDeg/sunAzimuthDeg`, plus one
   `HemisphereLight`. When shadows are enabled the sun's shadow camera (orthographic, range per §8.1) follows the focus point.
6. **Fog**: linear `Fog(hazeColor, viewDistance·fogNearFraction, viewDistance)` on low; aerial haze on medium/high — see [atmosphere](atmosphere.md). View distance comes from the graphics tier. Sun colour also comes from [atmosphere](atmosphere.md). Trees/rocks: [scatter](scatter.md); grass and bushes: [vegetation](vegetation.md) (one shared vegetation GLB, loaded once,
   disposed with the environment).
7. **Launch pad marker**: a flat concrete disc with a contrasting ring, sitting `padMarkerLiftM` above the pad height.
8. All materials come from `src/render/materials` (shared palette + factory). `dispose()` frees every geometry/material.

### 2.3 Distance Run extent

Use the same Island 01 data at 20 times the horizontal span in Distance Run. The authored
10 km square becomes a 200 km square with 200 m cells. The launch point moves from (0, 2,600)
to (0, 52,000) in XZ. Keep every elevation, sea level, pad marker size, 80 m pad clearance
and model dimension in metres. Apply the same multiplier to the procedural fallback.

Share the original height and mask arrays by reference. Sample collisions at the scaled cell size.
Switch the existing environment in place on changing mode. Reuse the terrain chunks, sky, lighting,
water, paint, vegetation models and instance buffers. Change the terrain group's XZ scale and move
the pad marker. Update the water depth coordinate conversion. In Distance Run follow the displayed
position with the sky box so the scaled pad and far end of the island stay inside it. Remove these
transforms on return to Play.

Reset cached tree tiles, grass cells and riverbed stone placements when the world changes. Keep
the same local spacing, view ranges, instance limits and streaming budgets as for Play. No map-wide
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
| lighting.sunElevationDeg             | 38          | deg   | 5–90           |                                                       |
| lighting.sunAzimuthDeg               | 135         | deg   | 0–360          | from +Z towards +X                                    |
| lighting.sunIntensity                | 3.0         | —     | —              |                                                       |
| lighting.hemiIntensity               | 1.2         | —     | —              |                                                       |
| lighting.shadowHalfSizeM             | 250         | m     | —              | shadow frustum half-size around focus                 |
| lighting.sunDistanceM                | 600         | m     | —              | light placed this far from focus along sun dir        |
| lighting.shadowBias                  | −0.0004     | —     | —              |                                                       |
| lighting.shadowNormalBiasM           | 0.5         | m     | —              |                                                       |
| fog.color                            | 0xa9c4dc    | rgb   | —              | also gradient sky colour                              |
| fog.nearFraction                     | 0.35        | —     | 0–1            | × view distance                                       |
| water.planeSizeFactor                | 2.2         | —     | ≥ 2            | plane side = factor × view distance                   |
| sky.scaleM                           | 100000      | m     | —              | SkyMesh box size (drawn at far plane)                 |
| sky.turbidity / rayleigh             | 2.5 / 1.2   | —     | —              | SkyMesh uniforms                                      |
| sky.mieCoefficient / mieDirectionalG | 0.005 / 0.8 | —     | —              | SkyMesh uniforms                                      |

Triangle budgets (terrain only): 200 render cells = 80 000, 100 = 20 000, 50 = 5 000 — within the ≤ 100–150k frame budget.

## 4. Interfaces

- `createSandboxWorld(config = ENVIRONMENT_CONFIG, seed = config.seed): SandboxWorld`
  - `SandboxWorld = WorldQuery & { heightfield: Heightfield; launchPad: LaunchPad; masks: TerrainMasks | null }` (masks: [terrain-erosion](terrain-erosion.md); null for the procedural island)
- `createDistanceWorld(world: SandboxWorld): SandboxWorld` returns a scaled view of the same island.
- `generateHeightfield(config, seed): Heightfield`, `sampleHeightBilinear(hf, x, z): number`, `createNoise2D(seed)`.
- `Heightfield { cellsPerSide, verticesPerSide, cellSizeM, halfExtentM, heights: Float32Array }`.
- Render: `createSandboxEnvironment(scene, world, graphics): SandboxEnvironment`
  - `{ root: Group, sun: DirectionalLight, update(focus: {x,y,z}): void, setWorld(world): void, setQuality(graphics): void, dispose(): void }`
  - `setWorld` accepts alternate horizontal scales of the same height and mask data.
- Render pure helper: `buildTerrainGeometryData(hf, { stride, seaLevelM, style, palette })`.

## 5. Rendering / Assets

No external assets. Colours: `src/render/materials/palette.ts`. Materials: node materials from `three/webgpu`
(work on both WebGPU and WebGL2 backends). `WaterMesh` addon is **not** used yet (needs a normal-map asset and a
reflection pass — too expensive for mobile low).

## 6. Out of scope (this stage)

Chunked/CDLOD terrain, props/trees/buildings, real reflections/refraction, Gerstner/FFT ocean, underwater rendering,
clouds, day/night cycle, terrain textures.

## 7. Acceptance criteria

- [x] Scaled collision and bounds match original samples including the coast. Heights and masks stay shared.
- [x] Switching modes and quality reuses the scene, aligns the pad, depth and sky, and restores Play.

- [x] Same seed → identical heightfield; different seed → different heightfield.
- [x] `groundHeightAt` returns stored heights at grid points and bilinear values between them.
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
250/250/380/540 m, High and Ultra with tree casters. Refresh bounds on live changes. Normal bias
0.16 m on high/ultra to keep tree shadows grounded (0.5 otherwise). Medium+ hemisphere sky blends
65% toward the atmospheric horizon in linear RGB, with 1.5× intensity and 1.25× ground bounce to
reveal detail under tree crowns. Low retains the base light. Verify extents and reversible switching.
Owner: `src/render/environment/lighting.ts`, `lighting.test.ts`. Checked reversible bounds in tests and reviewed the fixed meadow in WebGPU.

## Changelog
- 2026-12-12 — Implemented `createDistanceWorld` and `setWorld`. Tests check both data sources,
  shared buffers, scaled vegetation, the sky beyond 50 km and a round trip through graphics presets.
- 2026-12-12 — Specified a shared 20× horizontal island for Distance Run and reversible scene switching.
- 2026-12-12 — verified the longer-range lighting rig in WebGPU and forced WebGL2 production previews.
- 2026-12-12 — specified longer-range shadow coverage and atmospheric skylight.

- 2026-12-09 — created; implemented (heightfield, world query, terrain/water/sky/lights/fog/pad rendering).
- 2026-12-09 — tuned after implementation: added `hillContrast`, island radii 480/740 m & coast amp 0.25 (edges guaranteed sea), rock 125 m / snow 160 m, pad flat zone grown by one cell diagonal, sky + shadow parameters; water animates via TSL `time` (no timeS arg).
- 2026-12-09 — terrain shape now authored in Blender ([terrain-authoring](terrain-authoring.md)); procedural generator kept as fallback; tiers use `terrainRenderCells` + derived stride instead of a fixed `terrainStride`; `SandboxWorld.source` added.
- 2026-12-11 — water, fog colour/haze and sun colour now specified in [ocean](ocean.md) and [atmosphere](atmosphere.md); scatter in [scatter](scatter.md). `fog.color` is superseded by `ATMOSPHERE_CONFIG.hazeColor` (0xb4cde4) for fog and background.
- 2026-12-12: 10 km map — shadowHalfSizeM 250, sunDistanceM 1500, low-tier style rock 480 m / snow 620 m; terrain is chunked LOD (terrain-lod.md).
- 2026-12-12 — `SandboxWorld.masks` (erosion surface masks, [terrain-erosion](terrain-erosion.md)).
- 2026-12-12 — ground-cover layer (grass, bushes) and the shared vegetation model loader ([vegetation](vegetation.md)); terrain anti-tiling flag passed to the material.
