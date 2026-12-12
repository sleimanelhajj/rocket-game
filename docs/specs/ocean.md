# Ocean (water surface)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [environment-sandbox](environment-sandbox.md), [terrain-authoring](terrain-authoring.md), [renderer](renderer.md), [atmosphere](atmosphere.md) |
| Owner files | `src/config/ocean.ts`, `src/render/environment/ocean-waves.ts`, `src/render/environment/ocean-waves.test.ts`, `src/render/environment/water-depth.ts`, `src/render/environment/water-depth.test.ts`, `src/render/environment/sky-water-pad.ts` (`createWater`, `createWaterDepthTexture`), `src/render/materials/material-factory.ts` (`createWaterMaterial`) |

## 1. Purpose
Replace the striped placeholder water with a sea that reads as real from the air: moving wave shading,
turquoise shallows that deepen to dark blue, and white foam where the water meets the island.
Render only: the sim still treats water as the flat plane `y = seaLevelM`.

## 2. Behaviour
1. **Plane**: unchanged — a horizontal plane at `seaLevelM` that follows the focus point (environment-sandbox §2.2.3). Opaque.
2. **Waves (normals only)**: the surface stays flat; the shading normal comes from a sum of directional sine waves
   `h(x,z,t) = Σ Aᵢ·sin(kᵢ·(dᵢ·p) − ωᵢ·t)`, `kᵢ = 2π/λᵢ`, deep-water dispersion `ωᵢ = √(g·kᵢ)`.
   Normal = normalize(−∂h/∂x, 1, −∂h/∂z), computed analytically in the shader. A pure CPU mirror
   (`waveNormalAt`) is unit-tested. The tier picks how many waves (the first N of the list).
   **Chop:** the first `chopOctaves` entries of `chop` add a scrolling 3D noise (`mx_noise_vec3`, xy → slope x/z) so the swell doesn't look like parallel stripes.
3. **Distance fade**: the wave slope is multiplied by `1 − smoothstep(fadeStartM, fadeEndM, distance to camera)`, but never below `farSlopeKeep`, so far water doesn't sparkle/alias.
4. **Depth colour**: a single-channel depth texture is baked once from the heightfield
   (`buildWaterDepthData`, pure, tested): `depth01 = clamp((seaLevel − h) / deepAtM, 0, 1)`, 0 on land.
   It covers the map; outside it, clamp-to-edge gives the edge value (open sea is deep).
   Colour = mix(shallow → mid over `0…midAtM`, mid → deep over `midAtM…deepAtM`), sampled with bilinear filtering.
5. **Shore foam**: where depth < `foamDepthM`, foam bands move towards the shore
   (`sin(depth·bandsPerM·2π + t·speed)`), broken up by a 3D noise and faded out with depth. Foam is white, rough.
6. **Sky reflection**: Schlick fresnel (`F0` = 0.02) adds the haze/sky colour as emissive, strongest at grazing angles, so far water blends into the horizon. The sun's specular highlight comes from normal PBR lighting on the low roughness.
7. **Quality** follows the player's water option `graphics.waterDetail` (see [settings](settings.md) / `src/config/graphics.ts`): `'simple'` (`waterQuality = 'flat'`, low preset) → plain deep colour, no texture, no waves (cheap).
   Otherwise → `OCEAN_DETAIL[waterDetail]` (wave count, chop octaves, foam on/off).
8. The depth texture and material are disposed with the environment.
9. Share one depth texture across Play and Distance Run. Use the active world's horizontal extent
   as a live shader uniform to sample the same coastline without recreating the water material.

## 3. Parameters
Mirrored in `src/config/ocean.ts`.

| Name | Value | Unit | Notes |
|---|---|---|---|
| colour shallow / mid / deep | 0x5cc6c4 / 0x1d7d9e / 0x0b3a5a | sRGB | |
| midAtM / deepAtM | 4 / 26 | m | water depth |
| waves (dir°, λ m, A m) | (30, 62, 0.22) · (78, 31, 0.15) · (345, 17, 0.12) · (122, 9, 0.06) · (205, 5.3, 0.035) · (58, 3.1, 0.02) · (162, 1.9, 0.011) | — | dir measured from +X towards +Z; steepness k·A ≈ 0.04 each |
| chop (scale m, strength, speed /s) | (11, 0.07, 0.35) · (3.5, 0.05, 0.6) · (1.3, 0.035, 0.9) | — | noise slope octaves |
| g | 9.81 | m/s² | dispersion |
| fadeStartM / fadeEndM | 250 / 1600 | m | wave slope fade |
| farSlopeKeep | 0.25 | — | |
| foamDepthM | 1.8 | m | |
| foamBandsPerM | 0.9 | 1/m | |
| foamSpeed | 1.6 | rad/s | |
| foamNoiseScale | 0.07 | 1/m | |
| foamStrength | 0.9 | — | |
| roughness foam | 0.7 | — | water roughness is per detail (OCEAN_DETAIL) |
| fresnelF0 | 0.02 | — | |
| skyReflection | 0.85 | — | emissive multiplier |
| OCEAN_DETAIL | simple: flat · medium: 4 waves, 1 chop, foam · high: 6 waves, 2 chop, foam ×1.3 · ultra: 7 waves, 3 chop, foam ×1.6 wider, roughness 0.035 (sharper sun glitter) | | keyed by `graphics.waterDetail`; others roughness 0.07 |

## 4. Interfaces
- `waveNormalAt(x, z, tS, waves) → {x,y,z}` and `waveSlopeAt` (pure, `src/render/environment/ocean-waves.ts`).
- `buildWaterDepthData(hf, seaLevelM, deepAtM) → Uint8Array` (pure, `src/render/environment/water-depth.ts`).
- `createWaterMaterial(quality, ocean?)` in `material-factory.ts`: `ocean = { detail, depthTexture, depthTexels, mapHalfExtentM, skyColor }`; without it (or with `'flat'`) → plain colour.
- `createWaterDepthTexture(hf, seaLevelM, deepAtM)` in `sky-water-pad.ts` (R8 `DataTexture`, `unpackAlignment` 1).

## 5. Rendering / Assets
No downloaded assets; all procedural (TSL). Depth texture: `verticesPerSide²` bytes (161 KB for Island 01), R8, linear filter.

## 6. Out of scope
Vertex displacement, real reflections/refraction, transparency, underwater rendering, wakes/splashes.

## 7. Acceptance criteria
- [x] Wave normal is unit length and (0,1,0) with no waves; matches the finite-difference slope of the height sum (tests)
- [x] Depth data: land → 0, sea floor deeper than `deepAtM` → 255, linear in between (tests)
- [x] Browser (medium/high): moving wave shading, turquoise shallows, deep blue offshore, foam at the beaches
- [x] Low tier: plain colour material, no depth texture

### 7.1 Surf and depth
Keep the existing depth-colour bake and moving nearshore foam on Medium+. High/Ultra add
a second, broken line of surf offset by 0.65 of the local band width, scaled 0.35, tapering to zero
0.27 widths away. Tint it by existing noise. Blend towards mid-water 25% later on these two tiers
to show a wider turquoise shelf. Check Low has neither layer, and the outer line vanishes in deep water.

## Changelog
- 2026-12-12 — Implemented a live `mapHalfExtentM` uniform. Environment tests check that the same water material serves both island scales.
- 2026-12-12 — Specified a shared water depth map for both island scales.
- 2026-12-12 — implemented and tested detail-specific surf profiles. Reviewed coast in the island view.
- 2026-12-12 — specified broken outer surf and wider shallow shelf.
- 2026-12-11 — draft (terrain-authoring §9 step 3)
- 2026-12-11 — implemented; verified in the browser on high/medium/low and WebGL2. First look had one dominant swell reading as parallel stripes → lowered the two longest waves and added noise chop octaves.
- 2026-12-11 — quality now keyed by the player's `waterDetail` option (graphics options overhaul by another session) instead of the preset tier, so overrides work.
- 2026-12-11 — ultra water: 7th wave, 3rd chop octave, 1.6× wider shore foam, lower roughness for brighter glitter.
