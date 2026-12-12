# Rendering & App Tech Stack: Research and Recommendation

**Project:** Missile Launcher (working title). It is an original browser 3D game for desktop and mobile. The player launches a missile, then flies it: throttle, steering, fuel versus agility, low-altitude evasion, optional underwater runs, and strikes on ground, ship or submarine targets. Upgrades and new missile "eras" unlock between runs.
**Scope of this doc:** rendering engine, language and build, testing, game architecture, environment rendering, mobile web.
**Date:** 2026-12-09. Package versions come from the npm registry `latest` tag on this date unless noted otherwise.

---

## TL;DR: Recommended stack

| Layer | Choice | Version (npm `latest`, 2026-12-09) |
|---|---|---|
| 3D engine | **Three.js, vanilla**, using `WebGPURenderer` from `three/webgpu` (falls back to WebGL2 automatically) plus **TSL** for shaders | `three@0.187.0` (r187, 2026-10-30), `@types/three@0.187.0` |
| Language | TypeScript, strict mode | `typescript@7.0.2` (native compiler). Pin 6.x/5.9 if editor or plugin tooling lags |
| Build/dev server | Vite (Rolldown bundler) | `vite@8.4.2` |
| Unit/integration tests | Vitest (Node for sim logic; browser mode via Playwright provider for render smoke tests) | `vitest@5.1.2` |
| E2E / visual / perf smoke | Playwright, with mobile device emulation | `@playwright/test@1.65.2` |
| Game-state architecture | Lightweight ECS for the sim, using **koota**. Rendering objects stay plain Three.js | `koota@0.6.6` |
| Game loop | **Custom** fixed-timestep loop (60 Hz sim, interpolated render) | build |
| Meta state (shop/upgrades/save) | Plain TS store plus Preact signals | `@preact/signals@2.11.4` |
| UI / HUD | **DOM overlay**: Preact for menus/shop; direct DOM/CSS (or a canvas-2D layer) for the in-flight HUD, throttled to 10-20 Hz | `preact@11.3.0` |
| Touch input | `nipplejs` virtual stick, or a custom pointer-events stick | `nipplejs@1.0.4` |
| Gyro input | Native `DeviceOrientationEvent` (iOS `requestPermission()` on a user gesture) | build |
| Audio | **Thin custom Web Audio wrapper** (buses, pooled one-shots, doppler/engine loop). Howler only if speed matters more than control | `howler@2.2.4` (optional) |
| Save data | IndexedDB via `idb-keyval`, with a versioned schema and localStorage fallback | `idb-keyval@6.3.0` |
| Assets | glTF/GLB + **meshopt** compression, **KTX2** (Basis) textures, both via `@gltf-transform/cli` | `@gltf-transform/cli@4.5.1`, `meshoptimizer@1.3.0` |
| Sky | `SkyMesh` (three addon, WebGPU) first. Upgrade to `@takram/three-atmosphere` later | `three` addon / `@takram/three-atmosphere@0.19.1` |
| Water | `WaterMesh` addon for the first prototype, then a **custom TSL Gerstner/FFT ocean** | addon, then build |
| Terrain | **Custom** chunked/CDLOD heightmap terrain from `simplex-noise`, with the same heightfield queried on the CPU for collision | `simplex-noise@4.0.3` |
| Particles/VFX | **Custom TSL instanced trails and explosions** for the core missile trail. Evaluate `three.quarks` for secondary FX | `three.quarks@0.18.0` (evaluate) |
| Post-processing | Three's built-in node `RenderPipeline` (bloom, tone map, optional FXAA/SMAA). **Not** pmndrs `postprocessing`, which is WebGL-only and whose v7 is still beta | built-in |
| Physics | **Custom arcade flight model** plus heightfield/sphere collision. No physics engine. Rapier only if rigid-body debris is needed later | `@dimforge/rapier3d-compat@0.21.0` (deferred) |
| Debug | `lil-gui`, `stats-gl` (dev only) | `lil-gui@0.21.0`, `stats-gl@4.2.3` |
| PWA | `vite-plugin-pwa` (manifest with landscape orientation, offline cache of assets) | `vite-plugin-pwa@2.0.0` |

**Why this shape:** the game is a single fast-moving camera over large open terrain and water, with heavy VFX and few distinct meshes. That plays to Three.js's strengths: small core, the largest example and answer corpus (good for AI-assisted coding), first-class WebGPU with automatic WebGL2 fallback, and TSL shaders that compile to both WGSL and GLSL. Vanilla Three.js beats React Three Fiber here because the per-frame sim should not route through React, and R3F's WebGPU-default v10 is still in beta (`10.0.0-beta.1`). Babylon.js is the strongest alternative.

---

## 1. 3D engine comparison

### 1.1 Options at a glance

| Criterion | **Three.js (vanilla)** | **React Three Fiber + drei** | **Babylon.js** | **PlayCanvas engine** |
|---|---|---|---|---|
| Current version | `three@0.187.0` (r187, Oct 30 2026) | `@react-three/fiber@9.8.2` stable. v10 is `10.0.0-beta.1` (WebGPU default). `@react-three/drei@10.7.9` (drei 11 alpha) | `@babylonjs/core@9.39.0` (9.0 released Mar 26 2026) | `playcanvas@2.24.4` |
| Type | Rendering library | React renderer over Three.js | Full engine | Full engine (plus optional hosted editor) |
| WebGPU | `WebGPURenderer`, with automatic WebGL2 fallback, one codebase | Inherits from Three. Default only in v10 beta | Mature WebGPU engine plus WebGL2 engine | WebGPU with automatic WebGL2 fallback |
| Shader authoring | **TSL** (JS node graph, compiles to WGSL and GLSL) | TSL via `@react-three/tsl` (v10) | Node Material Editor, GLSL/WGSL | GLSL/WGSL chunks |
| Bundle (min+gz, core) | Roughly 170 kB core (tree-shakable) | Three plus React (about 45 kB) plus R3F | Largest. About 1.4 MB unminified reported for the full core; tree-shakable ES modules help | Medium. Single engine bundle |
| Terrain | No built-in; build or use a small community lib | Same as Three plus drei helpers | Built-in ground-from-heightmap, dynamic terrain extension | No built-in |
| Water/ocean | `WaterMesh` (flat reflective) addon; FFT ocean is DIY | Same | `WaterMaterial` (materials lib), community ocean demos | DIY |
| Sky | `SkyMesh` (Preetham, WebGPU), `@takram/three-atmosphere` | Same plus drei `<Sky>` | SkyMaterial, procedural textures | DIY / skybox |
| Particles | Community: `three.quarks`, `@newkrok/three-particles`, or TSL compute DIY | Same plus drei Sparkles/Trail | **Built-in CPU and GPU particle systems**, 9.0 flow maps | Built-in particle system |
| Post-FX | Built-in node `RenderPipeline` (bloom, DOF, SSR, etc.) | Same (pmndrs postprocessing is WebGL-only) | Built-in pipeline plus 9.0 Frame Graph | Built-in pipeline |
| Physics | None built-in (Rapier, cannon-es, custom) | `@react-three/rapier` | Havok plugin | Ammo/Physics integration |
| Ecosystem and examples | **Largest** (examples site, forum, tutorials, LLM training data) | Large (pmndrs) | Large, excellent official docs and Playground | Smaller; editor-centric docs |
| AI-assisted dev | **Best.** Huge corpus. Caveat: much training data predates WebGPU/TSL (r171+), so pin docs | Good, but adds React reconciliation subtleties and v9 to v10 churn | Good. Stable API, strong docs | Fair. Code-only (no editor) workflow is less documented |
| Mobile perf | Good. You control everything. WebGPU path CPU overhead is higher for many-mesh scenes, so instance aggressively | Slightly worse (React overhead if misused) | Good, but larger download and parse | **Very good**; historically mobile-first |
| Lock-in / risk | Low | Medium (React plus v10 migration) | Low to medium | Medium (company/editor-centric) |

### 1.2 Verdict per option

| Option | Verdict | Reasoning |
|---|---|---|
| **Three.js vanilla** | **Recommended** | Smallest core, fastest iteration, best AI support, TSL shaders for custom water, terrain and trail effects we will need anyway. The "missing" engine features (particles, terrain) are ones this game needs customized regardless. |
| R3F + drei | Not for the game loop | Great for UI-heavy 3D sites. For a physics-driven flight game the sim must run outside React anyway, so React mostly adds surface area. v10 (WebGPU default) is still beta. A small R3F garage/hangar screen could be revisited later. |
| Babylon.js 9 | **Strong runner-up** | Pick it if we want batteries included: built-in GPU particles, terrain helpers, water material, Havok physics, inspector. Cost: bigger bundle, fewer community snippets for stylized custom shaders, different idioms. |
| PlayCanvas 2.x | Viable, not preferred | Excellent mobile perf, WebGPU with fallback. Engine-only (no editor) usage has thinner docs and samples; the ecosystem centers on the hosted editor. |
| Others (Godot web export, Unity WebGL, Needle) | Not recommended | Large WASM downloads, slow mobile startup, weaker browser-native integration (DOM UI, PWA), and poorer fit for AI-assisted text-first development. |

### 1.3 WebGPU vs WebGL2 (decision)

- **Use `WebGPURenderer` from `three/webgpu`.** It picks WebGPU when available and otherwise transparently uses its built-in WebGL2 backend. TSL/node materials work on both backends. Classic `WebGLRenderer` cannot run node materials, so committing to `WebGPURenderer` early avoids writing every shader twice.
- WebGPU is on by default in Chrome/Edge (desktop since 113, Android since 121), Safari 26 (macOS/iOS/iPadOS, Sept 2025), and Firefox (Windows 141+, Apple Silicon macOS 145+).
- **Android caveat:** Chrome reports that about 23% of Android users lack Vulkan 1.1. Those devices get the WebGL2 backend, or WebGPU "compatibility mode" on GLES 3.1 since Chrome 146 (opt-in). **The WebGL2 path is a first-class target, not an edge case.**
- **Perf caveat:** a forum report (r183, May 2026) measured `WebGPURenderer` at about 2x slower CPU-side than `WebGLRenderer` in many-mesh scenes, with slower first frame due to pipeline compilation. Mitigations: instancing/batching (`InstancedMesh`, `BatchedMesh`), few materials, pipeline prewarm (`renderer.compileAsync`) during the launch countdown, and a dev toggle (`forceWebGL: true`) to A/B both backends on real devices.

---

## 2. Language, build and testing

| Concern | Options | Recommendation |
|---|---|---|
| Language | JS, TypeScript | **TypeScript strict.** `typescript@7.0.2` is the native (Go) compiler and fast. If a Vite/ESLint/IDE plugin is incompatible, pin the last 5.x/6.x until it catches up. |
| Bundler/dev | Vite 8, Webpack, Parcel, esbuild directly | **Vite 8** (`vite@8.4.2`). Rolldown is the single bundler since 8.0 (Mar 2026), with fast HMR. Use `?url`/`?worker` imports for assets and workers. |
| Unit tests | Vitest, Jest | **Vitest 5** (`vitest@5.1.2`). Run the flight model, fuel, damage, economy and save-migration tests in Node, headless and deterministic. |
| Browser tests | Vitest browser mode, Playwright | **Playwright 1.65** for E2E: boot, menu, launch, crash, shop flow. Use device emulation for iPhone/Pixel profiles and screenshot "golden" frames at fixed seeds (tolerant diffs). Vitest browser mode (with `@vitest/browser-playwright`) for render-smoke unit tests. |
| Lint/format | ESLint + Prettier, Biome, oxlint | Biome or ESLint 9 flat config plus Prettier. Low stakes; pick one. |
| Determinism | n/a | A seeded PRNG for terrain and AI makes tests and replays reproducible. |

**Testability tip:** keep `sim/` (pure TS, no Three imports) separate from `render/`. The sim then runs in Vitest without a GPU, and Playwright covers the integration.

---

## 3. Game architecture

### 3.1 ECS vs OOP

| Option | Version | Pros | Cons | Fit |
|---|---|---|---|---|
| **Simple OOP / module systems** | n/a | Simplest; AI writes it easily | Grows tangled once there are many projectiles, AA shells, targets and FX | OK for week-1 sandbox |
| **koota** (pmndrs) | `0.6.6` | Modern TS API, traits plus queries, change tracking, optional React hooks, built for real-time apps | Pre-1.0 API churn; smaller community | **Recommended** |
| **bitecs** | `0.4.0` | Fastest (SoA typed arrays), serialization utils | Lower-level, more boilerplate; numeric-array style is awkward for AI and newcomers | Good if counts get huge (thousands of flak shells) |
| **miniplex** | `2.0.0` | Very ergonomic object entities, React bindings | GC pressure at scale; slower development pace | OK |

**Recommendation:** koota for the sim world (missile, AA batteries, interceptors, shells, targets, pickups). Systems are plain functions run in a fixed order: input, then flight model, then guidance/AI, then collisions, then damage, then scoring. Three.js objects live in a render-side map keyed by entity and are synced once per render frame. Particles are **not** ECS entities; they are GPU-instanced buffers owned by the VFX system.

### 3.2 Loop

- **Fixed timestep (build custom, about 40 lines):** sim at 60 Hz (`dt = 1/60`) with an accumulator, max 5 substeps per frame to avoid a spiral of death, and render interpolation (`alpha`) between previous and current transforms. Drive it from `renderer.setAnimationLoop`.
- Use `THREE.Timer` (`Clock` is deprecated as of r183).
- Pause on `visibilitychange`; clamp large deltas after tab switches.

### 3.3 State management

| State | Where | Tool |
|---|---|---|
| Per-frame sim (positions, fuel, heat) | ECS world | koota |
| Run state (phase: briefing, launch, flight, impact, results) | Small finite-state machine in TS | build (or `xstate` if it grows) |
| Meta (currency, upgrades, unlocked eras, settings) | Store plus signals, persisted | `@preact/signals` (or `zustand@5.1.0` if the UI ends up as React) |

### 3.4 UI / HUD layer

| Option | Pros | Cons | Use for |
|---|---|---|---|
| **DOM overlay (Preact + CSS)** | Accessible, crisp text, easy layout, responsive, fast to build with AI | Must avoid per-frame layout thrash | **Menus, shop, upgrades, results, settings** |
| DOM HUD with direct `textContent`/CSS transforms at 10-20 Hz | Cheap, crisp | Need discipline (no React re-render per frame) | **Speed, altitude, fuel, throttle, threat warnings** |
| Canvas-2D overlay | Pixel control for gauges/radar | Manual layout and hit testing | Radar/minimap if needed |
| In-scene 3D HUD (sprites/troika text) | Diegetic | Text quality and cost on mobile | Target markers only (or project to screen and draw in DOM) |

**Recommendation:** Preact 11 (`preact@11.3.0`, about 4 kB) for screens; a hand-rolled HUD module writing to a few DOM nodes. Target brackets are projected to screen space and drawn as absolutely-positioned DOM elements or on a canvas-2D layer.

### 3.5 Input

| Device | Approach | Package |
|---|---|---|
| Keyboard | Action map (`pitch`, `yaw`, `roll`, `throttle±`, `boost`, `dive`) over `KeyboardEvent.code` | build |
| Mouse | Pointer Lock for mouse-aim flight on desktop; optional | native API |
| Gamepad | Gamepad API polling in the input system | native API |
| Touch | Left virtual stick (steer), right-side throttle slider and buttons; multi-touch via Pointer Events | `nipplejs@1.0.4` or build (custom is about 100 lines and gives full styling control) |
| Gyro | `DeviceOrientationEvent`; on iOS call `DeviceOrientationEvent.requestPermission()` from a tap; calibrate neutral on launch; offer it as an option, not the default | build |

All devices feed one normalized `ControlIntent` (pitch/yaw/roll in [-1,1], throttle [0,1]) consumed by the sim, which keeps the flight model input-agnostic and testable.

### 3.6 Audio

| Option | Version | Notes |
|---|---|---|
| **Custom Web Audio wrapper** | native | Engine loop with pitch tied to throttle, doppler-ish flybys, pooled one-shots, master/SFX/music buses, iOS unlock on first gesture. About 200 lines; full control. **Recommended.** |
| Howler.js | `2.2.4` | Mature, handles unlock and format fallback, has a spatial plugin. No release in years and maintenance is unclear. Acceptable for a quick start. |
| Three `PositionalAudio` | in three | Convenient 3D panning tied to the camera listener; works alongside a custom wrapper |

Formats: Opus/WebM plus AAC (`.m4a`) fallback for Safari. Keep SFX short and pre-decoded.

### 3.7 Save data

- `idb-keyval@6.3.0` (IndexedDB key/value) for profile and progression, with a **schema version plus migration functions** (Vitest-covered). Fall back to localStorage if IndexedDB is unavailable (some private modes).
- Call `navigator.storage.persist()` after the first meaningful progress, to reduce eviction (iOS can purge site data after 7 days of no use unless installed as a PWA).
- Optional later: export/import save as a JSON string for cross-device use.

### 3.8 Asset pipeline

| Asset | Format | Tool |
|---|---|---|
| Meshes (missiles, ships, SAM sites) | GLB, **meshopt**-compressed (decoder is smaller and faster than Draco, and also compresses animation) | `@gltf-transform/cli@4.5.1` (`optimize`, `meshopt`), `MeshoptDecoder` from `three/addons` |
| Textures | **KTX2 / Basis** (UASTC for normals, ETC1S for albedo) | `gltf-transform ktx2` / toktx; `KTX2Loader` with transcoder served from `/basis/` |
| Terrain | Procedural (seeded noise) plus optional 16-bit PNG heightmaps and splat maps | build |
| Audio | Opus plus AAC | ffmpeg |
| Loading | Loading screen with progress; prewarm shaders (`compileAsync`) before the launch sequence | build |

Draco remains acceptable for static meshes if artists' tools prefer it, but standardize on meshopt.

---

## 4. Environment rendering: package vs build

### 4.1 What exists

| Feature | Existing options | Status / notes |
|---|---|---|
| **Sky** | `SkyMesh` (Preetham analytic, WebGPU-only addon); `Sky` (WebGL variant); `@takram/three-atmosphere@0.19.1` (Bruneton precomputed scattering, WebGPU/TSL **done** per its status table) | SkyMesh is enough for a sandbox. Takram adds aerial perspective (distance haze), which makes low flight over terrain read well. Evaluate in milestone 2. |
| **Clouds** | `@takram/three-clouds` (volumetric) | WebGPU support listed as **work in progress**; it relies on the WebGL pmndrs composer. **Avoid for now**; use billboard or skydome clouds. |
| **Water** | `WaterMesh` addon (flat, reflective, WebGPU); legacy WebGL `Ocean`; `jbouny/fft-ocean` (WebGL, old); blog/reference WebGPU FFT oceans | There is **no maintained drop-in WebGPU/TSL FFT ocean package**. Start with WaterMesh, then write a TSL Gerstner-wave ocean (vertex displacement plus foam plus depth fade). Consider FFT via compute later. |
| **Underwater** | None packaged | Build: when the camera is below the water plane, switch fog color/density, add a caustics texture projection, distortion post pass, bubble trail particles, and a low-pass audio filter. |
| **Terrain** | `@interverse/three-terrain-lod@2.1.1` (quadtree LOD, three ≥0.182, low adoption); `three.terrain.js`; old `lod-terrain` (CDLOD, 2014) | **Build custom.** We need the same heightfield on the CPU for collision, terrain-following AI, and "fly low" radar masking. A chunked grid with geomorphing/skirts is a well-trodden pattern. |
| **Particles / VFX** | `three.quarks@0.18.0` (feature-rich, editor, `quarks.nodes` WebGPU path; WebGPU support is recent); `@newkrok/three-particles` (WebGPU compute, three ≥ r182); `core-vfx` (Three VFX, WebGPU) | **Build the core missile trail and explosions in TSL** (instanced billboards plus ribbon trail). They are the game's signature look and must be tuned for mobile overdraw. Spike `three.quarks` for secondary FX (debris, sparks, muzzle flashes) and adopt it if its WebGPU path is stable. |
| **Post-processing** | Three built-in node `RenderPipeline` (renamed from `PostProcessing` in r183): bloom, FXAA/SMAA, DOF, motion blur, SSR, AO; pmndrs `postprocessing@6.39.6` (WebGL-only; `7.0.0-beta.16`) | **Use built-in.** Do not mix pmndrs WebGL passes with `WebGPURenderer`. Mobile preset: tone map plus cheap bloom (half-res) only. |
| **Collision/raycast** | `three-mesh-bvh@0.10.0` | Use for ship/structure mesh hits if sphere tests are too coarse. Terrain collision uses the heightfield directly. |
| **Physics** | Rapier (`@dimforge/rapier3d-compat@0.21.0`), Havok (Babylon), cannon-es | **Not needed for core.** An arcade flight model (thrust, drag, lift-ish turning, G-limit by speed, fuel burn) is custom by design. |

### 4.2 Use a package vs build custom

| Component | Decision | Package (version) / reason |
|---|---|---|
| Renderer, scene graph, loaders (GLTF, KTX2, Meshopt) | **Package** | `three@0.187.0` |
| Shader language | **Package** | TSL (in `three`) |
| Sky (v1) | **Package** | `SkyMesh` addon |
| Atmosphere/haze (v2) | **Package (evaluate)** | `@takram/three-atmosphere@0.19.1` |
| Volumetric clouds | **Defer** | Takram clouds not WebGPU-ready; billboard clouds instead |
| Ocean surface | **Build** (start from WaterMesh) | No maintained TSL FFT ocean; Gerstner in TSL is about 200 lines and must match CPU wave height for ship bobbing and missile water entry |
| Underwater mode | **Build** | Game-specific |
| Terrain mesh and LOD | **Build** | Need shared CPU heightfield; packages are immature |
| Noise | **Package** | `simplex-noise@4.0.3` (CPU), TSL `mx_noise` (GPU) |
| Missile smoke trail, exhaust, explosions | **Build** | Signature visuals plus mobile overdraw control |
| Secondary particles | **Package (evaluate)** | `three.quarks@0.18.0` |
| Post-processing | **Package** | Three built-in `RenderPipeline` |
| Flight model / guidance / AA AI | **Build** | Core gameplay |
| Physics engine | **Skip (for now)** | Rapier later for debris only |
| Mesh collision accel | **Package (if needed)** | `three-mesh-bvh@0.10.0` |
| ECS | **Package** | `koota@0.6.6` |
| Fixed-step loop, input map, FSM | **Build** | Small, game-specific |
| Touch joystick | **Package or build** | `nipplejs@1.0.4` or about 100 lines custom |
| Audio | **Build** (thin wrapper) | Web Audio; `howler@2.2.4` optional |
| Save | **Package** | `idb-keyval@6.3.0` |
| UI screens | **Package** | `preact@11.3.0` + `@preact/signals@2.11.4` |
| PWA | **Package** | `vite-plugin-pwa@2.0.0` |
| Asset optimization | **Package** | `@gltf-transform/cli@4.5.1` |
| Debug UI / perf HUD | **Package** | `lil-gui@0.21.0`, `stats-gl@4.2.3` |

---

## 5. Mobile web concerns

### 5.1 Performance budget (mid-range phone, about 2022-era Android / iPhone 12-class)

| Metric | Budget | Notes |
|---|---|---|
| Frame rate | 60 fps target, 30 fps floor | Dynamic resolution: drop pixel ratio when frame time is above 20 ms |
| Pixel ratio | `min(devicePixelRatio, 1.5)` (1.0 low tier) | Biggest single win on phones |
| Draw calls | ≤ 100-150 per frame | Instancing/BatchedMesh; merge static props |
| Triangles | ≤ 300-500k visible | Terrain LOD does most of the work |
| Textures | KTX2, ≤ 2k (1k on low tier), total GPU memory ≤ about 150-200 MB | iOS Safari kills tabs on memory spikes |
| Transparent overdraw | Cap particle count and size; soft particles off on low tier | Smoke trails are the overdraw risk |
| Shadows | One cascaded/fitted directional shadow on desktop; blob/baked or off on mobile | |
| Post-FX | Mobile: tone map plus half-res bloom only | |
| Initial download | ≤ about 3-5 MB to first playable (JS ≤ about 700 kB gz) | Lazy-load later eras' assets |
| Startup | Shader prewarm during loading or countdown to avoid first-launch hitches | WebGPU pipeline compile cost |

Add **quality tiers** (Low/Med/High) auto-selected from a quick GPU benchmark plus backend type (WebGPU/WebGL2), and user-overridable. Watch for **thermal throttling**: test 10-minute sessions on real devices, not just emulation.

### 5.2 Platform constraints

| Concern | Reality (Dec 2026) | Mitigation |
|---|---|---|
| Fullscreen on **iPhone** | Fullscreen API is still unsupported for non-video elements (WebKit bug open; duplicate filed Mar 2026). It works on iPad and Android. | Promote **"Add to Home Screen" PWA** (`display: fullscreen/standalone`), use `100dvh` and `env(safe-area-inset-*)`. Request fullscreen on Android/desktop from a tap. |
| Orientation lock | `screen.orientation.lock()` needs fullscreen; not available on iPhone Safari | Manifest `"orientation": "landscape"` for installed PWA; otherwise show a "rotate your device" overlay; support portrait as a fallback layout if cheap |
| Audio unlock | Web Audio starts suspended until a user gesture | Resume `AudioContext` on the "Launch"/"Start" tap |
| Gyro | iOS requires `DeviceOrientationEvent.requestPermission()` from a gesture, over HTTPS | Opt-in in settings, with a calibrate button |
| Gestures | Pinch-zoom, pull-to-refresh, double-tap zoom, text selection | `touch-action: none` on canvas/controls, `overscroll-behavior: none`, `user-select: none`, viewport meta |
| Screen sleep | Phone dims mid-flight | Screen Wake Lock API during a run |
| Storage eviction | Safari can evict data for non-installed sites after inactivity | PWA install plus `storage.persist()`; export save option |
| WebGPU coverage gap | About 23% of Android lacks Vulkan 1.1 | WebGL2 backend is tested in CI (`forceWebGL`) and on a real low-end Android |
| Context loss | Mobile GPUs drop contexts under memory pressure or backgrounding | Handle device-lost/context-lost: reload assets or prompt restart |

### 5.3 PWA

`vite-plugin-pwa@2.0.0` provides the manifest (name, icons, `display`, `orientation: landscape`, theme color) and a Workbox service worker that precaches the app shell plus core assets, with runtime cache for era packs. This gives offline play and an installable home-screen icon, which is also the only real fullscreen path on iPhone.

---

## 6. Risks

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | `WebGPURenderer` CPU overhead / first-frame compile hitches on mobile | Med | High | Instancing, few materials, `compileAsync` prewarm, A/B `forceWebGL` per device class; benchmark in week 1 |
| 2 | WebGL2-fallback visual or behavior differences in TSL output | Med | Med | Playwright screenshot tests on both backends; keep shaders simple |
| 3 | Three.js release churn (renames like `PostProcessing`→`RenderPipeline`, TSL export removals in r186/r187) | High | Low-Med | Pin exact `three` version; upgrade deliberately per milestone; keep shader code centralized |
| 4 | AI assistants generate outdated Three.js (WebGL-era `ShaderMaterial`, `EffectComposer`, `Clock`) | High | Med | Project rules file stating "WebGPURenderer + TSL + RenderPipeline, r187"; link the official WebGPU/TSL manual pages; code review checklist |
| 5 | No turnkey WebGPU ocean or terrain packages, so custom work is needed | Certain | Med | Scope v1 to Gerstner ocean plus chunked terrain; FFT and CDLOD are later polish |
| 6 | Particle overdraw kills mobile fill-rate | High | High | Budget per tier, half-res particle pass option, short trail lifetimes, soft particles off on low |
| 7 | iPhone fullscreen/orientation limits hurt UX | Certain | Med | PWA install prompt, landscape overlay, safe-area-aware HUD |
| 8 | Pre-1.0 libraries (koota 0.6, three.quarks 0.18, takram 0.19) break APIs | Med | Low-Med | Wrap behind thin internal interfaces; pin versions |
| 9 | TypeScript 7 (native) tooling incompatibilities | Low-Med | Low | Fall back to the TS 5.9/6.x line for `tsc` if a plugin breaks |
| 10 | Howler unmaintained | Med | Low | Prefer the thin custom Web Audio wrapper |
| 11 | Floating-point precision over large maps (jitter far from origin) | Med | Med | Floating origin: re-center the world around the missile every N km |

---

## 7. Suggested sandbox milestone (tech only)

1. Vite 8 + TS + `three@0.187.0` with `WebGPURenderer`; backend indicator plus `stats-gl`; `?webgl=1` switch.
2. Fixed-step loop, input map (keyboard + touch stick), arcade missile flight model (Vitest-covered).
3. Procedural chunked terrain (seeded) plus CPU height query; `SkyMesh`; fog.
4. `WaterMesh` plane, then a TSL Gerstner ocean with a CPU-side wave function.
5. TSL instanced smoke trail plus explosion; built-in bloom via `RenderPipeline`.
6. Quality tiers, DPR cap, Playwright smoke test on emulated iPhone/Pixel, real-device check on one low-end Android.

---

## Sources

Engine releases and versions
- three.js releases: https://github.com/mrdoob/three.js/releases
- What's new in Three.js 2026 (r182–r187 timeline, WebGPU browser matrix, Safari 26): https://www.utsubo.com/blog/threejs-2026-what-changed
- three.js WebGPURenderer manual: https://threejs.org/manual/en/webgpurenderer
- three.js WebGPU post-processing manual: https://threejs.org/manual/en/webgpu-postprocessing
- three.js TSL docs: https://threejs.org/docs/TSL.html
- WaterMesh docs: https://threejs.org/docs/pages/WaterMesh.html
- SkyMesh docs: https://threejs.org/docs/pages/SkyMesh.html
- WebGPU renderer perf discussion (forum tag): https://discourse.threejs.org/tag/webgpu-renderer/1686
- Getting started with Three.js on WebGPU (ICS): https://ics.media/en/entry/250501/
- Babylon.js 9.0 announcement: https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0
- Babylon.js 9.0 part 3 (OpenPBR etc.): https://blogs.windows.com/windowsdeveloper/2026/04/02/part-3-babylon-js-9-0-openpbr-and-additional-engine-updates/
- Babylon.js 9.27 release note (gamedev.net): https://gamedev.net/news/babylonjs-9270-released-r5796/
- PlayCanvas Engine product page: https://playcanvas.com/products/engine
- PlayCanvas engine v2.20.0 announcement: https://forum.playcanvas.com/t/engine-v2-20-0/42387
- R3F v10 beta notes: https://newreleases.io/project/npm/@react-three/fiber/release/10.0.0-beta.1
- R3F v10 alpha 6 notes: https://newreleases.io/project/npm/@react-three/fiber/release/10.0.0-alpha.6
- Three vs Babylon vs PlayCanvas (2026): https://www.utsubo.com/blog/threejs-vs-babylonjs-vs-playcanvas-comparison
- Three.js vs Babylon.js (LogRocket, bundle sizes): https://blog.logrocket.com/three-js-vs-babylon-js/
- Overview of 3D web engines (Viverse): https://docs.viverse.com/optimization/overview-of-3d-web-rendering-engines

WebGPU platform support
- Chrome "What's new in WebGPU 146" (compatibility mode): https://developer.chrome.com/blog/new-in-webgpu-146
- Intent to Ship: WebGPU Compatibility mode (Android Vulkan stats): https://groups.google.com/a/chromium.org/g/blink-dev/c/N3RlLGCOTJ4

Build / test
- Announcing Vite 8: https://vite.dev/blog/announcing-vite8
- Announcing Rolldown 1.0: https://voidzero.dev/posts/announcing-rolldown-1-0
- Vitest 4 (browser mode, Playwright provider): https://main.vitest.dev/blog/vitest-4
- Vitest 4.1: https://main.vitest.dev/blog/vitest-4-1
- npm registry (versions queried 2026-12-09): https://registry.npmjs.org/ (e.g. https://www.npmjs.com/package/three)

Architecture libraries
- koota (pmndrs): https://github.com/pmndrs/koota
- bitECS: https://github.com/NateTheGreatt/bitECS
- miniplex: https://github.com/hmans/miniplex
- Archetype ECS in TS: why not bitECS/miniplex (tradeoffs): https://dev.to/grzott/archetype-ecs-in-typescript-why-i-didnt-use-bitecs-or-miniplex-22cb
- howler.js: https://howlerjs.com/ and maintenance discussion https://github.com/goldfire/howler.js/discussions/1594
- nipplejs: https://github.com/yoannmoinet/nipplejs

Environment / VFX
- three.quarks changelog: https://raw.githubusercontent.com/Alchemist0823/three.quarks/master/CHANGELOG.md
- three.quarks npm: https://www.npmjs.com/package/three.quarks
- @newkrok/three-particles (WebGPU compute): https://newkrok.github.io/three-particles/api/
- GPU-driven particle system (forum): https://discourse.threejs.org/t/gpu-driven-particle-system/94233
- @takram/three-atmosphere: https://www.npmjs.com/package/@takram/three-atmosphere
- @takram/three-clouds: https://www.npmjs.com/package/@takram/three-clouds
- jbouny/fft-ocean (WebGL reference): https://github.com/jbouny/fft-ocean
- Ocean simulation with FFT and WebGPU (reference write-up): https://barthpaleologue.github.io/Blog/posts/ocean-simulation-webgpu
- @interverse/three-terrain-lod: https://www.pkgstats.com/pkg:@interverse/three-terrain-lod
- terrain-cdlod reference repo: https://github.com/tschie/terrain-cdlod
- pmndrs/postprocessing (WebGL composer; v7 plans): https://github.com/pmndrs/postprocessing and https://github.com/pmndrs/postprocessing/issues/419

Mobile web
- WebKit bug: Fullscreen API on iPhone: https://bugs.webkit.org/show_bug.cgi?id=310661
- WebKit bug: ScreenOrientation lock on iPhone: https://bugs.webkit.org/show_bug.cgi?id=257695
- Apple forums: Fullscreen API missing on iPhone: https://developer.apple.com/forums/thread/770080
- caniuse Fullscreen API: https://caniuse.com/fullscreen
- W3C Screen Orientation (pre-lock conditions): https://www.w3.org/TR/2025/WD-screen-orientation-20251021
