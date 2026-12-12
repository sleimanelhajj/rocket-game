# Graphics settings (presets + per-option overrides)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [settings](settings.md), [renderer](renderer.md), [screens](screens.md), [rocket-effects](rocket-effects.md), [ocean](ocean.md), [atmosphere](atmosphere.md), [scatter](scatter.md), [vegetation](vegetation.md), [terrain-material](terrain-material.md) |
| Owner files | `src/config/graphics.ts`, `src/config/settings-defaults.ts`, `src/game/settings/settings-schema.ts`, `src/ui/screens/graphics-settings.tsx`, `src/game/settings/settings-store.ts` (first-run defaults) |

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
6. Settings schema v2: migration v1 → v2 adds `graphicsOverrides: {}`.
7. **First run** (nothing saved): the preset is `suggestQualityTier` — **High on every desktop**, Low on touch devices
   (renderer.md rule 9). A saved choice always wins; Reset returns to the suggested preset.

## 3. Parameters

### 3.1 Options (player-overridable) and presets
| Option | Values | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| `renderScale` (pixel-ratio cap) | 0.75 · 1 · 1.5 · 2 | 1 | 1.5 | 2 | 2 |
| `antialias` | bool | off | on | on | on |
| `terrainDetail` | low · medium · high · ultra | low | medium | high | ultra |
| `shadowQuality` | off · low · high · ultra | off | low | high | ultra |
| `water` | simple · medium · high · ultra | simple | medium | high | ultra |
| `vegetation` (trees & grass) | off · low · medium · high · ultra | off | medium | high | ultra |
| `effects` | low · medium · high · ultra | low | medium | high | ultra |
| `viewDistance` | near · medium · far · max | near | medium | far | max |
| `clouds` | bool | off | on | on | on |
| `fog` (fog & haze) | bool | on | on | on | on |
| `bloom` (glow) | bool | off | on | on | on |
| `ambientOcclusion` (GTAO) | bool | off | off | on | on |

### 3.2 UI (`GraphicsSettings`)
Preset segmented control; toggles: Clouds, Fog & haze, Glow (bloom), Ambient occlusion, Anti-aliasing (after restart);
segmented rows: Terrain detail, Water, Trees & grass, Shadows, Effects detail, View distance, Resolution.

### 3.3 Derived values
| Derived | From | Values |
|---|---|---|
| terrain LOD level | terrainDetail | finest stride + error ratio per level ([terrain-lod](terrain-lod.md)) |
| `terrainTextures` | terrainDetail | false only for low |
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
`sanitizeGraphicsOverrides`, `sameGraphics`, `isQualityTier`, `parseQualityTier`, `suggestQualityTier`,
`resolvePixelRatio`.

## 5. Rendering / Assets
Consumers: renderer (pixel ratio, shadows), terrain (LOD level, textures, anti-tiling), ocean (`waterDetail`), scatter
and ground cover (`vegetation`), atmosphere (`fog`, `clouds`, `viewDistanceM`), rocket effects (`effects`, `bloom`),
scene presenter (`bloom`, `ambientOcclusion`).

## 6. Out of scope
Automatic quality from measured FPS; per-option restart prompts.

## 7. Acceptance criteria
- [x] Every tier resolves; Ultra ≥ High on every option (tests: `graphics.test.ts`)
- [x] Overrides beat the preset; invalid / no-op overrides are dropped (tests)
- [x] v1 settings migrate to v2 with empty overrides (tests: `settings-schema.test.ts`)
- [x] Picking a preset clears overrides; toggling Clouds stores an override and shows "customised" (tests: `screens.test.tsx`)
- [x] Ambient occlusion on for High/Ultra only, overridable, invalid values dropped (tests); first-run desktop default
      High, saved choice wins (tests: `graphics.test.ts`, `settings-store.test.ts`)
- [ ] GPU time per tier re-measured after the vegetation/AO update (2026-12-12; not yet — the pane is throttled)
- [x] GPU time per tier on the 10 km map (before the vegetation/AO update) (1280×960 canvas, DPR 1.25, three views over the island, 30 frames + GPU wait, 2026-12-12): low 3–5.5 ms, medium 1.9–2.4 ms, high 1.8–2.7 ms, ultra 3–5.6 ms — all far inside 16.7 ms. (In the desktop app's browser pane the page itself is throttled to ≈2 fps; that is the pane, not the game.)

## Changelog
- 2026-12-11 — created: 4 tiers (Ultra added), per-option overrides, clouds/fog/bloom toggles, settings schema v2
- 2026-12-12 — `terrainRenderCells` and `terrainStrideFor` removed (chunked LOD replaced them); view distances 3 / 5 / 8 / 12 km for the 10 km map; GPU times measured per tier
- 2026-12-12 — `ambientOcclusion` option (GTAO, High/Ultra); vegetation one step richer per preset (Medium → medium,
  High → high: grass and bushes from Medium up); first run uses `suggestQualityTier` (desktop High — it was never
  wired before, so everyone started on Medium); `HIGH_TIER_MIN_CORES` removed
