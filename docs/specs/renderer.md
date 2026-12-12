# Renderer Bootstrap & Graphics Quality

| Field       | Value                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Status      | implemented                                                                                                 |
| Stage       | 1                                                                                                           |
| Depends on  | [architecture](architecture.md), [tech-stack](tech-stack.md), [environment-sandbox](environment-sandbox.md) |
| Owner files | `src/render/core/**`, `src/config/graphics.ts`                                                              |

## 1. Purpose

Creates and owns the Three.js renderer and the scene, handles resizing and pixel ratio, and defines the graphics
quality tiers (low / medium / high) every render module reads. One codebase for WebGPU and WebGL2.

## 2. Behaviour

1. Renderer = `WebGPURenderer` from `three/webgpu`. It uses WebGPU when available and automatically falls back to its
   WebGL2 backend otherwise.
2. URL flag `?webgl=1` (also `true`) forces the WebGL2 backend (`forceWebGL: true`) — for A/B testing on devices.
3. `createRenderContext` is **async**: it awaits `renderer.init()` so the chosen backend (`'webgpu' | 'webgl2'`) is known.
4. The canvas fills its parent element. A `ResizeObserver` on the parent (plus `window` `resize`) updates the renderer
   size and notifies `onResize(width, height)` listeners (the camera module updates its aspect there).
5. Pixel ratio = `min(devicePixelRatio, tier.pixelRatioCap)`.
6. Tone mapping ACES Filmic, output colour space sRGB.
7. `setQuality(settings)` applies pixel ratio and shadow-map on/off at runtime (marks scene materials `needsUpdate`).
   `antialias` is creation-time only — it applies on next page load / context re-creation.
8. `dispose()` stops the animation loop, disconnects observers/listeners, removes the canvas and disposes the renderer.
   Scene content is disposed by its owners (e.g. environment `dispose()`).
9. Default tier: `suggestQualityTier` → `low` for coarse-pointer (touch) devices, `high` for every desktop (measured
   GPU time of high ≈ medium). Used as the first-run settings default (`createSettingsStore(storage, { defaults })` in
   `app.ts`); the user's saved setting (settings spec) overrides it. `DEFAULT_QUALITY_TIER` (medium) remains the fallback
   for unparsable values.

## 3. Parameters

Mirrored in `src/config/graphics.ts` (`GRAPHICS_TIERS`).

| Name             | low      | medium   | high     | Unit          | Notes                                |
| ---------------- | -------- | -------- | -------- | ------------- | ------------------------------------ |
| pixelRatioCap    | 1.5      | 1.5      | 2        | ×             | tech-stack budget: 1.5 on mobile     |
| antialias        | false    | true     | true     | —             | creation-time                        |
| shadows          | false    | true     | true     | —             | sun shadow map                       |
| shadowMapSize    | 512      | 1024     | 2048     | px            | unused when shadows off              |
| waterQuality     | flat     | animated | animated | —             |                                      |
| skyQuality       | gradient | physical | physical | —             | physical = SkyMesh                   |
| viewDistanceM    | 3000     | 5000     | 8000     | m             | fog end (ultra 12000); camera far should be ≥ this |
| default tier     | —        | ✔        | —        | —             | `DEFAULT_QUALITY_TIER`               |

## 4. Interfaces

- `createRenderContext(canvasParent: HTMLElement, graphics: GraphicsQualitySettings, options?: { forceWebGL?: boolean }): Promise<RenderContext>`
- `RenderContext { renderer, scene, backend, setQuality(graphics), onResize(cb): unsubscribe, size(): {width,height}, dispose() }`
- Pure helpers: `shouldForceWebGL(search: string)`, `resolvePixelRatio(dpr, graphics)`,
  `getGraphicsSettings(tier)`, `parseQualityTier(value)`, `suggestQualityTier(hints)`.
- The integrator drives frames with `renderer.setAnimationLoop(cb)` and `renderer.render(scene, camera)`.

## 5. Rendering / Assets

None.

## 6. Out of scope (this stage)

Post-processing pipeline (bloom), dynamic resolution, shader precompile (`compileAsync`) during loading — Stage 2+.

## 7. Acceptance criteria

- [x] Tier table selectable by name; unknown names fall back to the default tier.
- [x] Pixel ratio never exceeds the tier cap; low/medium cap = 1.5.
- [x] `?webgl=1` detection is a pure, tested function.
- [x] Derived stride of every tier divides the heightfield grid (200 procedural, 400 authored) — tests in `graphics.test.ts`.
- [ ] Visual: runs on WebGPU and with `?webgl=1`; resizing the window keeps the canvas full-size and undistorted.

## 8. Open questions

- Auto-downgrade tier on sustained low FPS (later stage).

## Changelog
- 2026-12-12 — default tier: every desktop starts on high (rule 9 is now wired into first-run settings); core-count threshold removed

- 2026-12-09 — created; implemented.
- 2026-12-09 — `terrainStride` replaced by `terrainRenderCells`; render resolution no longer tied to the height-map resolution.
- 2026-12-11 — `terrainTextures` tier flag (low off, medium/high on); see [terrain-material](terrain-material.md)
- 2026-12-11 — frames go through `createScenePresenter` (emissive-only bloom on medium/high, direct render on low); see [rocket-effects](rocket-effects.md)
- 2026-12-11 — graphics presets now Low/Medium/High/Ultra with per-option overrides (quality settings resolved by `getGraphicsSettings(tier, overrides)`); see [graphics-settings](graphics-settings.md)
- 2026-12-12 — `terrainRenderCells` removed (terrain uses chunked LOD, [terrain-lod](terrain-lod.md)); view distances raised for the 10 km map; full tier table in [graphics-settings](graphics-settings.md)
