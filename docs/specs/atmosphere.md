# Atmosphere (aerial haze, sun colour, clouds)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [island-environment](island-environment.md), [renderer](renderer.md) |
| Owner files | `src/config/atmosphere.ts`, `src/render/environment/atmosphere-math.ts`, `src/render/environment/atmosphere-math.test.ts`, `src/render/environment/atmosphere.ts`, `src/render/environment/lighting.ts` (sun colour), `src/render/environment/island-environment.ts` (`applyFog`, `applySky`), `src/config/clouds.ts`, `src/config/clouds.test.ts`, `src/render/environment/sky-water-pad.ts` (`applyClouds`), `src/render/environment/{sky-weather,weather-effects}.ts` |

## 1. Purpose
Distant terrain should fade into the sky the way real air does (aerial perspective): bluer and lighter with
distance, thinner haze higher up, a warm glow looking towards the sun. The sun's light colour and the glow
come from the same function, so lighting and haze agree.

## 2. Behaviour
1. **Sun colour**: `sunColorForElevation(elevationDeg)` (pure, tested) blends linearly in elevation from `sunLowColor` at `lowElevationDeg` to `sunHighColor` at `highElevationDeg` (clamped). Used by the sun `DirectionalLight` (replaces the fixed palette colour) and by the haze sun glow.
2. **Haze factor** (pure mirror `hazeFactor`, tested; shader in `atmosphere.ts`):
   - `d` = distance camera → fragment, `hAvg` = max(0, mean of camera and fragment height above sea).
   - `optical = d · densityPerM · densityScale[viewDistance] · exp(−hAvg / scaleHeightM)`; `f = 1 − exp(−optical)`.
   - Far-plane hide: `f = max(f, smoothstep(fadeStartFraction · viewDistance, viewDistance, d))`, so the terrain/sea edge is always fully hazed at the view distance.
   - `f ≤ maxHaze` before the far-plane term.
3. **Haze colour**: `hazeColor` (matches the physical sky's horizon) mixed towards the sun colour by `sunGlow · max(0, dot(viewDir, sunDir))^sunGlowExponent`.
4. Applied with `scene.fogNode` (all fog-enabled materials, including other systems' meshes). The sky mesh has fog off.
5. **Quality**: `graphics.fog = false` → no fog at all. Otherwise `skyQuality = 'gradient'` (when clouds and fog are both off) keeps the cheap linear `Fog` (island-environment §2.2.6); `'physical'` uses the aerial haze node. `scene.background` = `hazeColor` always.
6. **Clouds** (player option `graphics.clouds`): the physical sky's built-in procedural cloud layer (three `SkyMesh`: fbm clouds projected on a sky plane, drifting). On → `CLOUDS_CONFIG.on`, or `CLOUDS_CONFIG.rich` at `viewDistance = 'max'` (ultra preset; clouds is only on/off, so richness follows the view distance); off → coverage and density 0, which skips the cloud branch in the sky shader (no cost). Applied on every quality change (`applyClouds`, mapping `cloudLookFor`, pure, tested). Needs the physical sky: with `skyQuality = 'gradient'` (low preset) there are no clouds.

## 3. Parameters
Mirrored in `src/config/atmosphere.ts`.

| Name | Value | Unit | Notes |
|---|---|---|---|
| hazeColor | 0xb4cde4 | sRGB | ≈ physical sky horizon |
| densityPerM | 0.00009 | 1/m | at sea level: 30 % haze at 4 km, 50 % at ≈ 7.7 km (clear day; 10 km map) |
| densityScale by viewDistance near / medium / far / max | 1 / 1 / 1 / 0.82 | × | softer, longer haze at max (ultra preset) |
| scaleHeightM | 700 | m | haze thins with height |
| maxHaze | 0.92 | — | before far-plane hide |
| fadeStartFraction | 0.8 | × viewDistance | |
| sunGlow / sunGlowExponent | 0.55 / 8 | — | |
| sunLowColor / sunHighColor | 0xffa860 / 0xfff6ea | sRGB | |
| lowElevationDeg / highElevationDeg | 5 / 37 | ° | |
| cloud coverage / density / scale / speed / elevation | 0.44 / 0.6 / 0.00085 / −0.000011 / 0.49 | — | SkyMesh uniforms in `src/config/clouds.ts` |
| clouds rich (viewDistance max) | 0.48 / 0.75 / 0.00079 / −0.000011 / 0.45 | — | more, denser, larger clouds |

## 4. Interfaces
- `sunColorForElevation(deg) → [r,g,b]` sRGB 0…1; `hazeFactor(distanceM, cameraHeightM, pointHeightM, viewDistanceM, cfg)` (pure, `src/render/environment/atmosphere-math.ts`).
- `createAtmosphereFog(cfg, sunDir, sunColorSrgb, viewDistanceM) → { node, setViewDistance, setDetail, setDensityScale, setLight, setMist }` (TSL, `src/render/environment/atmosphere.ts`). View distance, sun direction, the colour and strength of the glow, and mist use uniforms so weather changes reuse the shader.
- Which settings get the haze: `graphics.fog && graphics.skyQuality === 'physical'`; no new graphics setting.

## 6. Out of scope
Volumetric 3D clouds and light shafts remain out of scope. Terrain materials approximate passing cloud shadows. [Sky and weather](sky-weather.md) governs daylight, the second cloud layer and precipitation. The values in §3 are baselines that change with weather and time.

## 7. Acceptance criteria
- [x] Sun colour is warmer at low elevation, whiter at high (tests)
- [x] Haze grows with distance, shrinks with height, reaches 1 at view distance (tests)
- [x] Browser (medium/high): far ridges fade into the sky colour, no visible terrain/sea edge at the horizon
- [x] Low tier: no added valley haze or glare

### 7.1 Valley fog and glare
The view distance override selects detail (near, medium, far, max). Medium and above, when fog is enabled, add optical depth equal to distance × 0.00016/m ×
exp(−max(0, fragment height)/85 m) × 1/(1+abs(camera height−fragment height)/300 m).
Mist increases this low-altitude optical depth in two drifting bands. Both bands use world coordinates
and move at 2.2 m/s. The Near setting adjusts base haze density and skips the bands.
Max view distance uses a base haze density multiplier of 0.82.
High and Ultra add a sun-facing core of 0.4 × max(0,view·sun)^96 to the existing glow,
and use Mie g = 0.88 in the sky (base 0.8). Keep sky visible when fog is disabled.
Verify diminishing valley haze with elevation, peak glare toward sun only, and live toggle.

## Changelog
- 2026-12-13 — Linked the high cloud layer, fog response and moving light to the shared [weather clock](sky-weather.md).
- 2026-12-13 — implemented live sun and horizon uniforms for changing daylight and weather.
- 2026-12-12 — implemented fog and glare controls keyed by view distance, tested height falloff and inspected the island.
- 2026-12-12 — specified valley haze, ridge separation and directional sun glare.
- 2026-12-11 — draft (terrain-authoring §9 step 4)
- 2026-12-11 — implemented; `scene.fog` stays set (linear) for anything that reads it, `scene.fogNode` overrides it on medium/high. Verified in the browser.
- 2026-12-11 — respects the player's `fog` option (off = no fog).
- 2026-12-11 — clouds toggle (§2.6) via the SkyMesh cloud layer.
- 2026-12-11 — ultra (viewDistance max): softer, longer haze (densityScale 0.6) and a richer cloud look.
- 2026-12-12 — 10 km map: `densityPerM` 0.00028 → 0.00009 (mountains 4 km away were washed out); view distances now 3 / 5 / 8 / 12 km ([graphics-settings](graphics-settings.md))
