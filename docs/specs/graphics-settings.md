# Graphics settings (presets + per-option overrides)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [settings](settings.md), [renderer](renderer.md), [screens](screens.md), [rocket-effects](rocket-effects.md), [ocean](ocean.md), [atmosphere](atmosphere.md), [scatter](scatter.md), [vegetation](vegetation.md), [terrain-material](terrain-material.md) |
| Owner files | `src/render/core/{render-context,adaptive-resolution}.ts` and their tests, `src/config/graphics.test.ts`, `src/ui/screens/screens.test.tsx`, `src/game/perf.ts`, `src/game/perf.test.ts`, `src/game/benchmark-flag.ts`, `src/game/app.ts`, `src/main.ts`, `src/render/environment/island-environment.ts`, `src/render/effects/post-processing.ts`, `src/config/graphics.ts`, `src/config/settings-defaults.ts`, `src/game/settings/settings-schema.ts`, `src/ui/screens/graphics-settings.tsx`, `src/game/settings/settings-store.ts` (first-run defaults) |

## 1. Purpose
Four presets (**Low · Medium · High · Ultra**; Ultra looks best) plus per-option overrides, so players can, for
example, keep High but switch clouds or fog off. Every render system reads one resolved
`GraphicsQualitySettings` object; nothing reads the raw tier.

## 2. Behaviour
1. Settings store `graphicsQuality: QualityTier` and `graphicsOverrides: Partial<GraphicsOptions>`.
2. `resolveGraphics(tier, overrides)` = preset values, then overrides, then derived values (§3.3).
3. `sanitizeGraphicsOverrides(tier, raw)` drops unknown keys, invalid values and values equal to the preset
   (so an override list never holds no-ops). The settings sanitizer runs it on every load/update.
4. Picking a preset clears all overrides. Any override → the preset label reads "Graphics preset (customised)".
5. On change the game compares old/new with `sameGraphics` and only re-applies what changed (renderer, effects
   tier, bloom, environment). Anti-aliasing applies after a restart (WebGPU context option).
6. Settings schema v3 preserves the overrides added in v2, see [settings](settings.md).
7. **First run** (nothing saved): the preset is `suggestQualityTier` — Low on touch devices, up to four processors or up to 4 GiB reported memory, Medium on five or six processors and High otherwise
   (renderer.md rule 9). A saved choice always wins; Reset returns to the suggested preset.

## 3. Parameters

### 3.1 Options (player-overridable) and presets
| Option | Values | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| `renderScale` (pixel-ratio cap) | 0.75 · 1 · 1.5 · 2 | 1 | 1.5 | 2 | 2 |
| `adaptiveResolution` | bool | on | on | on | on |
| `antialias` | bool | off | on | on | on |
| `terrainDetail` | low · medium · high · ultra | low | medium | high | ultra |
| `shadowQuality` | off · low · high · ultra | off | low | high | ultra |
| `water` | simple · medium · high · ultra | simple | medium | high | ultra |
| `vegetation` (trees & grass) | off · low · medium · high · ultra | low | medium | high | ultra |
| `effects` | low · medium · high · ultra | low | medium | high | ultra |
| `viewDistance` | near · medium · far · max | near | medium | far | max |
| `clouds` | bool | off | on | on | on |
| `fog` (fog & haze) | bool | on | on | on | on |
| `bloom` (glow) | bool | off | on | on | on |
| `ambientOcclusion` (GTAO) | bool | off | off | off | on |

### 3.2 UI (`GraphicsSettings`)
The preset selector accompanies toggles for Adaptive resolution, Clouds, Fog & haze, Glow (bloom), Ambient occlusion and Anti-aliasing (after restart).
Segmented controls set Terrain detail, Water, Trees & grass, Shadows, Effects detail, View distance and Resolution.
When the first-run device hints suggest Low or Medium and the selected preset is higher,
show one line under the selector suggesting that lower preset for smoother play.
Hide the hint at or below the suggested tier and whenever the device defaults to High.
Only the player can apply the suggestion. Opening Settings preserves saved choices,
custom overrides and adaptive resolution.

### 3.3 Derived values
| Derived | From | Values |
|---|---|---|
| terrain LOD level | terrainDetail | finest stride + error ratio per level ([terrain-lod](terrain-lod.md)) |
| `terrainTextures` | terrainDetail | false only for Low, which uses smooth vertex colours and a generated 16 KiB base tile |
| anti-tiling, grass colour patches | terrainDetail | medium+ ([terrain-material](terrain-material.md) rule 11) |
| tree detail distance, grass/bush radius | vegetation | [vegetation](vegetation.md) §4 |
| `shadows`, `shadowMapSize` | shadowQuality | off → false; 512 · 1024 · 2048 · 4096 |
| `waterQuality` / `waterDetail` | water | simple → flat, else animated; detail = water |
| `skyQuality` | fog, clouds, tier | physical unless Low with clouds and fog off |
| `viewDistanceM` | viewDistance | 3 000 · 5 000 · 8 000 · 12 000 m (10 km map) |
| effects tier | effects, bloom | `effectsSettingsFor(g)` — particle budgets 300 · 900 · 1 800 · 3 200 |

## 4. Interfaces
`QualityTier`, `GraphicsOptions`, `GraphicsOverrides`, `GraphicsQualitySettings`, `GRAPHICS_PRESETS`,
`GRAPHICS_OPTION_VALUES`, `GRAPHICS_TIERS`, `resolveGraphics`, `getGraphicsSettings(tier, overrides?)`,
`sanitizeGraphicsOverrides`, `sameGraphics`, `isQualityTier`, `parseQualityTier`, `suggestQualityTier`, `suggestLowerPreset`,
`resolvePixelRatio`.

## 5. Rendering / Assets
Consumers: renderer (pixel ratio, shadows), terrain (LOD level, textures, anti-tiling), ocean (`waterDetail`), scatter
and ground cover (`vegetation`), atmosphere (`fog`, `clouds`, `viewDistanceM`), rocket effects (`effects`, `bloom`),
scene presenter (`bloom`, `ambientOcclusion`).

## 6. Out of scope
Automatic changes to the selected preset and per-option restart prompts.

## 7. Acceptance criteria
- [x] Checked that the hint only recommends a lower tier on constrained devices (`graphics.test.ts`).
- [x] Every tier resolves; Ultra ≥ High on every option (tests: `graphics.test.ts`)
- [x] Overrides beat the preset; invalid / no-op overrides are dropped (tests)
- [x] v1 settings migrate to v2 with empty overrides (tests: `settings-schema.test.ts`)
- [x] Picking a preset clears overrides; toggling Clouds stores an override and shows "customised" (tests: `screens.test.tsx`)
- [x] Ambient occlusion on for Ultra only, overridable, invalid values dropped (tests); first-run desktop default
      follows device hints, saved choice wins (tests: `graphics.test.ts`, `settings-store.test.ts`)
- [x] Vegetation/AO re-measured via WebGPU queue, see §8.
- [x] GPU time per tier on the 10 km map (before the vegetation/AO update) (1280×960 canvas, DPR 1.25, three views over the island, 30 frames + GPU wait, 2026-12-12): low 3–5.5 ms, medium 1.9–2.4 ms, high 1.8–2.7 ms, ultra 3–5.6 ms — all far inside 16.7 ms. (In the desktop app's browser pane the page itself is throttled to ≈2 fps; that is the pane, not the game.)

## 8. Development GPU benchmark (implemented)
Vite dev only, exact ?perf=1 flag. Release renderer resources on success or error. Fresh renderer per preset, no stored overrides. Fixed 1280×720 canvas parent and drawing buffer independent of preview size,
DPR 1, FOV 60°. Eye → target in metres: pad (22,17,2606) → (0,15,2600), meadow (520,59,2420) →
(520,54,2350), island (0,1650,3050) → (0,120,0). Load the real scene including vegetation, settle
120 environment ticks per view, discard 8 warm-ups, report median of 30 WebGPU queue-completion times (includes CPU submission).
Use the queue for all presets because multipass timestamps returned zero on Medium.
Display vendor and architecture reported by the active WebGPU device, or “undisclosed”. Optional
`?perf=1&power=low` requests low-power and runs only Medium. The hint does not prove adapter selection.
Never report a missing timer as zero. Show a still per view for comparison. Targets High ≤10 ms, Ultra ≤16.7 ms.
- [x] Collect all twelve baseline cells, repeat after optimisation and check fixed views for visual regressions.

### 8.1 Results, 2026-12-12
In-app Chromium on a Windows laptop with RTX 5060 Laptop and AMD Radeon adapters. Milliseconds including JS submission and queue wait, not pure GPU execution or FPS.
The fixed-camera workload excludes input and simulation. The initial measurement preceded the adapter label.
Final verification with the label showed `nvidia blackwell` for all tiers. With `power=low`, Medium
still selected NVIDIA (2.80 / 2.75 / 2.75 ms). Neither AMD integrated nor desktop hardware was verified.

| Tier | Baseline pad / meadow / island | Optimised | With realism |
|---|---|---|---|
| Low | 3.30 / 3.40 / 3.30 | 3.45 / 3.35 / 3.45 | 3.60 / 3.40 / 3.20 |
| Medium | 3.05 / 3.10 / 5.80 | 2.70 / 2.70 / 3.00 | 2.85 / 2.70 / 2.80 |
| High | 6.05 / 5.95 / 5.55 | 3.20 / 2.90 / 3.05 | 2.90 / 2.80 / 2.80 |
| Ultra | 6.30 / 7.80 / 6.10 | 2.90 / 2.95 / 2.80 | 2.90 / 3.00 / 2.75 |

On the final adapter-labelled build, Low measured 3.20 / 3.30 / 3.20 ms, Medium 2.90 / 3.05 / 2.80,
High 2.90 / 2.80 / 2.80, and Ultra 2.85 / 2.80 / 2.90.
A repeat after optimisation gave High 3.00 / 2.80 / 2.80 and Ultra 2.80 / 2.60 / 2.90.
GPU clocks, browser scheduling and pipeline warmup can vary. Do not attribute the full difference to culling.
Screen inspection at all tiers confirmed populated views. Low has no scatter or AO.

#### Distance Run follow-up, 2026-12-12
After [scatter and ground cover reuse](scatter.md), the in-app WebGPU preview reported
`nvidia blackwell` on all tiers. Each value is the median of 30 queue wall times in ms
at 1280×720. Both columns use pad / meadow / island order.

| Tier | First pass | Repeat |
|---|---|---|
| Low | 3.60 / 3.90 / 3.30 | 3.40 / 3.20 / 3.20 |
| Medium | 2.80 / 2.80 / 3.00 | 2.70 / 2.90 / 3.00 |
| High | 2.90 / 2.80 / 3.00 | 2.80 / 2.80 / 3.00 |
| Ultra | 2.80 / 2.85 / 3.05 | 2.85 / 2.90 / 2.90 |

The live in-app preview intermittently slowed down. The [HUD](hud.md) measured 1 FPS
on High during a slow period in portrait and at 1280×720. No console errors accompanied
the slowdown. Its cause remains open. The queue benchmark cannot establish live frame rate.

### 8.2 Cost controls
AO uses half resolution with 9 samples on High and lower overrides, 12 on Ultra. Rebuild on budget changes.
Near trees use spatial batches and include altitude in the distance to full-detail geometry.

### 8.3 Distance Run island scaling, 2026-12-12

Compared the same renderer on the original 10 km and expanded 200 km maps, in the
in-app WebGPU browser at 1280×720 on `nvidia blackwell`. Both use the same 1,001 × 1,001
height samples. Horizontal spacing grows, so distant features are farther apart and
slopes appear gentler. The scope here is the cost of the change in map scale.

Each fixed view used eight warm-up frames and 30 timed frames. The table gives median
milliseconds from submission through queue completion, in pad / meadow / overview order.
The second pass reversed the order of the map sizes. For scale k of 1 or 20, place the
pad eye at (22, 17, pad.z + 6), the meadow eye at (520k, 59, 2420k) and the high eye at
(0, 1650, 3050k). Preserve the original viewing direction for each view.

| Tier | 10 km | 200 km | 200 km repeat | 10 km repeat |
|---|---|---|---|---|
| Low | 3.30 / 4.65 / 5.60 | 5.05 / 3.60 / 4.30 | 3.60 / 3.45 / 3.35 | 5.45 / 4.95 / 4.70 |
| Medium | 6.10 / 5.90 / 5.85 | 5.90 / 5.90 / 5.00 | 5.85 / 5.80 / 5.70 | 5.85 / 6.15 / 5.90 |
| High | 6.20 / 6.10 / 6.05 | 6.15 / 6.05 / 5.70 | 6.00 / 6.00 / 5.35 | 6.40 / 6.60 / 6.10 |
| Ultra | 6.15 / 7.40 / 6.30 | 6.30 / 6.25 / 5.35 | 5.95 / 7.25 / 4.80 | 6.20 / 7.75 / 6.10 |

For the moving test, advance the camera from (0, 550, pad.z) by −17 m in Z each frame.
Each pass timed 120 frames, including CPU environment updates, render submission and
the wait for queue completion. Each cell gives the median / 95th percentile in ms.

| Tier | 10 km | 200 km | 200 km repeat | 10 km repeat |
|---|---|---|---|---|
| High | 7.20 / 9.70 | 6.50 / 8.50 | 6.50 / 8.10 | 7.50 / 9.60 |
| Ultra | 8.60 / 13.30 | 8.90 / 12.30 | 7.40 / 11.20 | 7.70 / 13.10 |

Neither pass showed a consistent penalty for the larger island. These local wall times
include CPU work and scheduler delays. Full gameplay, pure GPU execution and other
devices can differ. The earlier intermittent slowdown remains a separate observation.

A separate 160-frame CPU replay with stand-in models exposed an expensive descent into
uncached grass. Limiting refills to six new cells per frame reduced the observed peak
from 26.02 to 4.69 ms on High and from 41.69 to 5.97 ms on Ultra. At altitude the mean
scatter update fell from 1.37 to 0.64 ms on High and from 3.15 to 1.90 ms on Ultra.
See [vegetation](vegetation.md) and [scatter](scatter.md) for the streaming rules.

### 8.4 Distance Run relief comparison

In development, use `?perf=1&course=distance` to load the actual Distance Run environment,
place both models at its pad and compare the same three views before and after the terrain change.
Use metres and the existing resolution, warm-ups, timing method and presets.

| View | Eye | Target |
|---|---|---|
| Pad | 6, 17, 26018 | 0, 16, 26000 |
| Foothills | 0, 220, 25000 | 0, 120, 22800 |
| Ridges | 0, 1100, 22400 | 0, 200, 19900 |

Also time 120 moving frames per preset from (0, 550, 26000) toward −Z in 17 m steps.
Include environment updates in each moving sample and report median and nearest-rank p95.
Keep ordinary `?perf=1` on the original Play views. Run the comparison on the same device,
repeat noisy runs and report any regressions. The normal game must never run this benchmark.

#### Measured 2026-12-13

The in-app Chromium preview reported WebGPU on `nvidia blackwell` for all passes.
Each fixed cell lists the three medians in ms in pad / foothills / ridges order. Before uses
the unchanged terrain from `af835c8` with the new test route. After uses the final relief,
triangle queries, streamed meshes and cached noise coordinates.

| Preset | Before A | Before B | After A | After B |
|---|---|---|---|---|
| Low | 3.50 / 3.55 / 3.20 | 4.15 / 3.55 / 3.15 | 4.45 / 3.30 / 3.25 | 3.45 / 3.10 / 3.75 |
| Medium | 5.50 / 4.70 / 3.90 | 5.25 / 4.50 / 4.25 | 4.35 / 4.95 / 4.35 | 4.80 / 4.00 / 4.30 |
| High | 6.00 / 5.60 / 4.45 | 5.70 / 4.35 / 4.45 | 5.60 / 3.85 / 4.00 | 5.70 / 4.35 / 5.25 |
| Ultra | 5.80 / 5.10 / 4.50 | 5.55 / 5.25 / 4.05 | 5.70 / 5.35 / 4.00 | 5.80 / 5.50 / 4.00 |

Moving route, median / 95th percentile in ms, including environment updates.

| Preset | Before A | Before B | After A | After B |
|---|---|---|---|---|
| Low | 3.40 / 5.60 | 3.30 / 5.50 | 3.35 / 5.50 | 3.40 / 5.80 |
| Medium | 5.70 / 6.60 | 5.60 / 6.60 | 4.80 / 6.50 | 4.85 / 6.50 |
| High | 5.90 / 7.40 | 5.90 / 7.30 | 5.70 / 7.20 | 5.70 / 7.30 |
| Ultra | 7.40 / 10.50 | 6.95 / 10.00 | 6.70 / 10.00 | 7.15 / 11.00 |

No consistent moving median regression across presets. A few views cost more, including
the Low and Medium ridge views and Ultra foothills. Ultra p95 reached 11.00 ms on the second
pass. Earlier relief builds measured 6.00 ms moving on High and 6.95–7.10 on Ultra. These
queue wall times include CPU submission and scheduling noise. They exclude game simulation,
startup, switching modes and the HUD. Do not infer FPS or performance on other devices.

### 8.5 Runtime optimizations, 2026-12-13

Repeated §8.4 in the in-app Chromium preview, WebGPU on NVIDIA Blackwell, before
(`957e5cc`) and after. All twelve views rendered at 1280×720 with adaptive scaling
excluded. Fixed view cells show the pad / foothill / ridge medians in ms.

| Preset | Before A | Before B | After A | After B |
|---|---|---|---|---|
| Low | 5.45 / 5.15 / 5.05 | 5.15 / 4.10 / 4.35 | 3.10 / 3.00 / 3.10 | 3.10 / 3.10 / 3.05 |
| Medium | 6.30 / 6.70 / 5.95 | 6.25 / 6.80 / 6.40 | 2.85 / 2.80 / 2.70 | 2.85 / 2.85 / 2.90 |
| High | 8.45 / 6.45 / 6.20 | 11.55 / 10.10 / 11.65 | 3.10 / 2.85 / 2.95 | 3.15 / 3.05 / 2.90 |
| Ultra | 9.45 / 9.95 / 6.40 | 20.70 / 18.10 / 12.65 | 2.95 / 3.00 / 2.85 | 3.00 / 2.90 / 2.85 |

Moving route at 550 m, median / p95 queue wall time in ms.

| Preset | Before A | Before B | After A | After B |
|---|---|---|---|---|
| Low | 4.85 / 6.70 | 3.90 / 7.00 | 3.10 / 4.10 | 3.00 / 4.10 |
| Medium | 6.65 / 11.60 | 6.70 / 12.90 | 3.25 / 4.90 | 3.20 / 6.20 |
| High | 7.75 / 11.80 | 10.85 / 19.60 | 3.70 / 5.10 | 3.70 / 5.10 |
| Ultra | 10.50 / 16.80 | 12.55 / 22.20 | 5.75 / 8.40 | 5.80 / 8.00 |

Host load varied substantially, including on Low where vegetation and shadows were
already off. These measurements include CPU submission, GPU work and scheduling noise.
At 550 m shadows are still updating. Do not attribute the whole difference to culling
or extrapolate it to gameplay FPS, phones or integrated graphics. See the isolated
[5 km CPU replay](scatter.md#81-high-flight-and-descent) and [shadow update
counts](island-environment.md#81-long-range-sun--skylight).

#### Controlled comparison at 5 km

For this check, build two temporary in-memory versions with the same Vite configuration
and benchmark enabled. Use the sources at `957e5cc` and the updated sources. In both,
change only the moving camera's Y from 550 to 5,000 m and label its output accordingly.
Keep the same starting Z, look target, steps, models, full-size buffer and 120 samples.
Run before A, after A, after B, before B. No changes to the shipped benchmark.

| Preset | Before A median / p95 (ms) | Before B | After A | After B |
|---|---|---|---|---|
| Low | 3.00 / 4.10 | 3.00 / 5.40 | 3.00 / 5.90 | 3.10 / 5.00 |
| Medium | 3.20 / 5.20 | 3.15 / 4.80 | 2.80 / 4.10 | 2.80 / 4.80 |
| High | 3.70 / 5.80 | 3.90 / 5.60 | 2.90 / 5.30 | 2.90 / 5.70 |
| Ultra | 5.70 / 7.40 | 5.60 / 7.40 | 2.80 / 4.70 | 2.80 / 5.70 |

At this height the game skips the ground shadow pass and vegetation processing. Ultra's
median fell by about half. Low's second median rose 0.10 ms and its p95 varied both ways.
High p95 changed little. This paired comparison is more representative of the altitude
optimizations than the separate 550 m runs.

## 9. Adaptive resolution

During the visible flight screen, including the platform and the impact animation, aim for 60 fps by changing only the 3D buffer in 10% steps. Bound the final multiplier at 90–100% for Low and 80–100% for Medium through Ultra. Use consecutive half-second windows.
Require two overloaded windows before reducing and eight smooth windows before increasing.
An overloaded window has at least two frames over 20 ms and at least 20% over that limit.
A smooth window averages under 18 ms with at most one frame over 20 ms.
Ignore isolated hitches and long gaps. Reset on resize, graphics change and outside flight.
Keep DOM text, controls, camera aspect, simulation and saved preferences independent.
The Graphics switch uses existing v3 overrides. Turning it off and the developer benchmark
both use fixed resolution. Tests cover overload, stability, recovery, bounds, opt-out and resets.

## Changelog

- 2026-12-19 — Added an optional lower preset suggestion in Graphics settings. The 28 graphics,
  settings store and adaptive resolution unit tests passed. The screen test verifies that a Medium suggestion preserves saved High settings until selected.
- 2026-12-19 — Low now shares the smooth grid, skips atlas requests and uses two samples of one local noise tile. The shadow, resolution and scatter budgets are unchanged.
- 2026-12-19 — Low defaults to Low vegetation. terrainTextures controls the full terrain atlas only.

- Added CPU and memory hints for the first-run preset. See [portable campaign build](performance.md).

- Phase 2.5 · Use a single HDR colour resolve for Medium and High, with a four-tap edge filter when anti-aliasing is enabled. Ultra keeps separate emissive bloom and GTAO. The opt-out and quality controls remain available.

- 2026-12-15 · Reserve default GTAO for Ultra and preserve explicit overrides. See the [range review](range-presentation.md).

- 2026-12-13 — Added adaptive resolution, a saved opt-out, a fixed-size benchmark regression
  test and the repeated Distance Run comparisons in §8.5.
- 2026-12-13 — Implemented and ran the Distance Run benchmark on both surfaces and inspected all twelve views.
- 2026-12-13 — Specified repeatable 200 km terrain views and a moving test for Distance Run.
- 2026-12-12 — Measured 10 km and 200 km courses with stationary and moving cameras and recorded descent CPU costs.
- 2026-12-12 — Repeated the queue benchmark after the Distance Run changes and recorded the live preview slowdown separately.
- 2026-12-12 — confirmed production ignores `?perf=1` and ships no benchmark gallery. WebGPU and forced WebGL2 both reached the game.
- 2026-12-12 — added adapter identity and low-power Medium probe via `src/render/core/render-context.ts`.
- 2026-12-12 — recorded queue baseline and specified tier-dependent AO sampling.
- 2026-12-12 — specified fixed-camera benchmark, timing fallback and comparison criteria.
- 2026-12-11 — created: 4 tiers (Ultra added), per-option overrides, clouds/fog/bloom toggles, settings schema v2
- 2026-12-12 — `terrainRenderCells` and `terrainStrideFor` removed (chunked LOD replaced them); view distances 3 / 5 / 8 / 12 km for the 10 km map; GPU times measured per tier
- 2026-12-12 — `ambientOcclusion` option (GTAO, High/Ultra); vegetation one step richer per preset (Medium → medium,
  High → high: grass and bushes from Medium up); first run uses `suggestQualityTier` (desktop High — it was never
  wired before, so everyone started on Medium); `HIGH_TIER_MIN_CORES` removed
