# Portable campaign build

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `scripts/build-runtime-assets.mjs`, `assets/runtime/models/course-01.glb`, `src/render/environment/packed-model.test.ts`, `scripts/runtime-delivery.ts`, `vite.config.ts`, `src/core/runtime-assets.ts`, `src/core/packed-asset.ts`, `src/config/graphics.ts`, `src/render/environment/scatter-placement.ts`, `src/render/environment/terrain-atlas.ts`, `src/render/environment/packed-model.ts`, `src/game/app.ts`, `src/game/loading.jpg`, `src/main.css`, `src/core/runtime-delivery.test.ts`, `index.html`, `src/game/{intro,mission-media.test,campaign-flight.test}.ts`, `src/render/environment/{scenery-impact,fracture-warmup.test,rural-texture,rural-texture.test}.ts` |

## Behaviour

### Loading and impact measurements · verified locally

Measure the same local production first visit and landmark contacts in a fresh Chrome profile per flight before and after. Keep the default input path, 1152 × 720 window, same GPU, browser, preset and scene. Log time to first launch controls after skipping the story and separate it from playing the story. Record impact frame gaps and outliers including the initial contact. Avoid starting optional physics, large buffers or redundant world setup on the path to the first interactive menu. Preserve cinematic timings, difficulty, visual settings, terrain collision and saved damage. Protect the analytic fallback, cancellation and replay. Do not run low-end device tests in this pass.

- Render the first splash directly with the campaign fleet and a matching alpine setting. The JPEG must be under 200,000 bytes. Do not decode optional rigid-body physics at scene construction. Schedule one heavy background job through the existing details queue. Preserve the analytic debris fallback if priority work delays it.

- Keep the production folder below 50,000,000 bytes. Resolve assets relative to the HTML. Emit only the Medium texture derivative where available, then High or the original. Ship binary geometry and fallback height data once in gzip form. Retry failed packs once and support missing native gzip with Three's bundled decoder. Preserve source exports for development.
- On first launch select Low for touch, up to four logical processors or up to 4 GiB reported memory. Select Medium for five or six processors, otherwise High. Ignore missing hints and respect saved settings.
- Give optional terrain readbacks a separate frame window after network completion to avoid simultaneous canvas copies. Preserve startup previews.
- Fill mapped forests on Medium and higher by increasing broadleaf acceptance. Preserve clearings, exclusions and instance caps.
- Preload the campaign fleet and launcher alongside the terrain contact field. Exclude the retired WX17 upgrades. Fingerprint intro.webm when the export is present.

- Include the runtime dependency notices in the distribution root. Track shipped media and source records in [the campaign register](../../assets/CREDITS.md).

- During flight defer new optional terrain readbacks and civilian geometry jobs. Keep pending target models, effect sheets and other refinements moving. Resume on the pad or after the impact presentation.

## Desktop release measurements

On the same desktop, use headless Chrome 159 at 1152 × 720 and a fresh local profile for each production run. Compare the previous standalone build with the release branch, before the radio picture hold change. Record wall-clock times from navigation and frame intervals with requestAnimationFrame. The impact window starts 150 ms before the impact HUD and ends three seconds after. A long interval is at least 50 ms. These are browser frame intervals, including CPU and scheduling delays. They cannot isolate GPU execution.

| First visit, opening and flyover skipped, three interleaved pairs | Previous median | Release median |
|---|---:|---:|
| Play available | 1,642 ms | 609 ms |
| Pad controls available | 2,530 ms | 2,692 ms |
| Encoded resources completed by the pad | 8.57 MB | 3.81 MB |
| Worst first-flight frame | 215 ms | 194 ms |
| Worst opening impact frame | 69 ms | 18 ms |
| 95th percentile opening impact frame | 6 ms | 6 ms |
| Long intervals per opening impact | 1 | 0 |

Play samples were 1,708 / 1,606 / 1,642 ms and 609 / 665 / 535 ms. The corresponding worst impact gaps were 69 / 64 / 87 ms and 19 / 18 / 18 ms. Skipping immediately still exposes first-flight stalls up to 233 ms. It delayed the median pad by 162 ms. Film cancellation affects completed resource counts.

With the full opening and flyover in one pair, Play arrived at 1.506 → 0.529 s, film playback at 2.11 → 1.00 s and the pad at 22.209 → 21.065 s. The first-flight peak was 26 → 28 ms and impact peak 51 → 14 ms. Completed resources were 22,225,659 → 21,909,523 bytes. Measure hosted traffic separately.

For returning missions, restore separate career checkpoints on Medium at 100% resolution with adaptive scaling off. Bracken HQ peaks were 32 / 33 → 31 / 21 ms and 95th percentiles 7 / 9 → 7 / 7 ms. The airfield pair regressed from 27 to 33 ms peak and 8 to 15 ms at the 95th percentile. None of these contacts exceeded 50 ms. More airfield repetitions and profiling the immediate skip path are the remaining priorities. No low-end devices were tested.

The [startup hints](runtime-preload.md), [streaming work](loading-stalls.md) and smaller 120,673-byte splash (formerly 437,833) let Play overlap pad preparation. Optional physics preparation and village texture delivery share the background work budget. [City fragments](city-view.md) reuse layouts and geometry. The ten-lot CPU probe measured 128.91 → 11.05 ms for first setup and 146.42 → 20.24 ms for rebuilding saved rubble, at up to 23.2 MiB of cached buffers in that probe.

## Earlier production sample

Fresh headless Chrome 159 on local preview, 1280 × 720, 32 logical processors, 16 GiB browser hint. With the film skipped, the menu mark arrived at 0.87 s and launch controls were visible by 2.80 s, including a 200 ms test delay. Resource Timing reported 3.57 MB completed by then. The first Space input at 3.01 s overlapped a 1.75 s animation frame gap. A new player may still see a pause before lift-off. The full woodland and village packs stayed deferred through impact. The next 277 frame intervals after the gap had a 95th percentile of 18.2 ms. The starter travelled 114 m and earned $11. No HTTP or page errors were recorded.

An earlier run with the complete opening and background warm-up reached controls in 10.19 s including the nine-second broadcast. These are individual local samples. Browser frame cadence does not measure GPU time. Public hosting, slower physical devices, live ads and cross-device accounts have not been verified.

## Smaller terrain uploads
Owner files also include scripts/pack-terrain.py, src/render/environment/{terrain-material,highland-sky-range,terrain-atlas,terrain-atlas.test}.ts and src/game/starter-surface.ts.
- Build 512 px terrain layers and a 768 px relief layer for release instead of 1024 and 1536. Halve each dimension of the packed WebP data, filtering the data planes separately. Keep the full authoring set and original starter scans intact. Require all eleven release layers together below 7 MB.
- Begin fetching starter surfaces alongside models and the graphics context. Give a ready model batch up to 650 ms extra to get the starter surface into shader warmup. Slow starters upgrade after compile as before. Never hold controls for the full scans. Defer optional high-resolution terrain readbacks in flight.


## First launch readiness
Prepare the campaign pad and course before shader compilation. Show Play and the locked Sandbox for a fresh player before shader warmup. Overlap that warmup with the film when the player clicks early. Keep flight input disabled during the [opening](opening-film.md), which is fetched on Play only when the film is due. Allow Escape to skip the intro. A returning player can continue to use the menu during warmup. Owner files include src/game/intro.ts, src/game/player-input.ts and src/game/app.ts.


The introductory video and Skip button mount alongside the loading panel above it. The fixed game container creates its own stacking context. Never nest the video there. Restore the loading layer on skip if initial preparation is still pending.

During a returning player's early Play action, hide flight controls through preparation. Menu and workshop actions remain available. At readiness show controls and attach input together.

## Stable release forest

Use the project's compact vegetation-01.glb for production. Keep two pine and two broadleaf variants, matched far cards, animated grass, bushes, rock and overhead canopy. Reuse available village plants for missing variants. Avoid swapping the entire woodland when results appear. Keep preview and full vegetation-02 artwork in development. Omit those two packs from production. Aim for a release under 20,000,000 bytes. Owners include src/render/environment/{vegetation-models,scatter}.ts, scripts/runtime-delivery.ts and src/core/runtime-delivery.test.ts.

## Current production sample

Local headless Chrome 159 at 1280 × 720 with the 19,864,352 byte standalone build. 51 files. HTML and script references are relative. Fresh run skipped the intro at 0.86 s. Returning run used the existing menu. Both accepted the first Space press. The first flight reached 114 m and earned $11. The second saw the saved balance.

| Save | Controls from navigation | First frame after input | Flight p95 | Worst flight gap | Worst workshop gap |
|---|---:|---:|---:|---:|---:|
| Fresh | 3.07 s | 47 ms | 6.4 ms | 827 ms | 352 ms |
| Returning | 2.35 s | 11 ms | 6.3 ms | 188 ms | 355 ms |

The intermediate 24.08 MB build with full woodland had a 3.4 s first workshop gap. Larger frame gaps remain under investigation. These are single runs in a controlled local browser. No physical phone, Chromebook, hosted portal or GPU time claim is implied.

## First-play budget

In CrazyGames builds admit starter terrain, silhouettes and contact geometry during the intro. Hold optional stratum downloads until the first interactive pad. Still spread decoding over frames and defer heavy uploads during flight. Package just the active mission films and both radio cues. Owner files include `src/config/mission-media.ts`, `scripts/runtime-delivery.ts`, `src/core/runtime-assets.ts` and `src/game/app.ts`.

## Measured work reduction

**Status** Verified in local Chrome · Owner files `src/render/environment/{highland-sky-range,road-surface,city-view,terrain-lod-mesh,terrain-overview,scatter,ground-cover}.ts`.

Keep the visual presets, mission payouts and difficulty fixed. Measure a Low first flight with the same viewport, CPU throttling and backend before and after. Pair sampled frame rates with deterministic checks on offscreen triangles, duplicate road loads, hidden city transforms and vegetation uploads. Document the actual adapter name and distinguish emulation from hardware.

### First flight, 2026-12-19

The local production builds used the same flight from a clean browser profile. Skip both opening sequences, let the launcher settle for 4.5 seconds, launch at 27° without steering, and stop the airborne measurement at the first impact frame. Chrome 159 ran headlessly with the RTX 5060 Laptop GPU, CPU throttling at 4×, four reported threads, 4 GB reported memory, auto Low and adaptive resolution enabled. The low-power WebGPU request still returned NVIDIA Blackwell. Touch used a 390 × 844 CSS viewport at DPR 3. These are emulated conditions on this laptop.

Each cell is the average of two approximately 3.9-second runs per build. Reverse build order on the second pass. Measure distinct canvas-rendering frames using WebGL drawElements or WebGPU getCurrentTexture, coalesced by document timeline tick. The interval is the mean of each run’s 95th percentile frame spacing. It includes CPU, streaming and graphics time. Headless frame rates may exceed the refresh rate of a physical screen.

| Viewport / renderer | Old FPS | New FPS | Old interval | New interval |
|---|---:|---:|---:|---:|
| 1280 × 720 WebGL 2 | 44.25 | 67.15 | 36.65 ms | 24.85 ms |
| 1280 × 720 WebGPU | 55.10 | 87.40 | 29.70 ms | 20.05 ms |
| Touch WebGPU | 62.45 | 124.65 | 33.25 ms | 12.90 ms |

The first round of culling and reuse alone had mixed timings. A Chrome profile then showed renderer bookkeeping and buffer writes dominating flight. A separate WebGPU trace over the first 3.2 seconds counted 22,383 terrain submissions over 173 observed frames on the old build and 12,071 over 282 on the new one. That is about 129 versus 43 terrain draws per frame after [grouping tiles](terrain-lod.md). All-object submissions averaged 287 versus 198. The larger tiles trade finer culling for fewer submissions. The submitted terrain triangle estimate rose from about 24k to 31k per frame. No per-pixel quality or simulation change was required.

Counter checks also found one lane texture load instead of three, zero hidden district child matrix updates across ten frames (previously 30 for the selected objects), and zero redundant uploads for a stable 2,000-root batch across ten camera shifts. At sea level, 50° vertical FOV, 16∶9 and −38° pitch, range geometry fell from 67,584 triangles to zero. The 49,152-triangle horizontal view remained unchanged. Long high-altitude flights, physical phones and inexpensive laptops still need separate measurements.

## Airfield model delivery

After the Blender export, run `node scripts/build-runtime-assets.mjs . --course-only` from the repository. The course has vertex colours and no embedded images. Use the installed meshoptimizer for this single export. Leave all texture files and unrelated model inputs unchanged. Compare every exported root, attribute and index with the runtime kit in `packed-model.test.ts` before building. The runway extension and maintenance building must both be present in the production pack.

## Changelog

- 2026-12-19 — Measured menu, pad, flight and impact frame intervals separately. Documented the remaining immediate-skip and airfield costs.

- 2026-12-19 — Rebuilt the runtime course only. Verified eleven roots against the Blender source. The 1,423,856-byte GLB is 515,310 bytes in its runtime pack.

- 2026-12-19 — Measured work reduction.
- Added the portal first-play detail budget and the 22-mission asset roster.

- 2026-12-18 — Removed the menu replay path for loading the opening film.

- 2026-12-18 — Implemented compact woodland, 512 px terrain layers, bounded starter warmup, first-input readiness and protected intro stacking. Verified fresh and returning launches. The eleven terrain derivatives total 4,780,094 bytes.
- 2026-12-18 — Replaced the loading still with original gameplay, added a digest check, relative asset manifest, packed retries, quality selection and staged refinement.

## District budget (implemented)

Owner files and changelog in [city view](city-view.md) and [loading stalls](loading-stalls.md). Keep the district pack off the initial path. Reuse geometry, switch detail by proximity and do no walker work at distance.

### City build measurements

2026-12-18, standalone Chrome 159 at 1440 × 840, isolated profile, loopback. The complete 52-file folder measured 24,062,083 bytes. The optional Basic build measured 24,063,163 bytes. The 4,663,305-byte film and 278,217-byte city pack were both absent from the initial workshop requests. First Play loaded the film. Choosing Dunrock loaded the city pack once. All five districts shared it.

The largest animation-frame interval per district was 54.5 ms, 24.2 ms, 12.2 ms, 18.2 ms and 18.2 ms in visit order Dunrock, Glenhaven, Kilbrae, Strathmore and Alderwick. The first workshop showed a 230.2 ms gap during initial preparation. Film start through first pad showed 497.0 ms, manual replay through workshop 375.8 ms, and the final flight through settled results 133.4 ms. The intervals include scene changes, browser automation and screenshots. They are single-run frame intervals, not GPU timings. The 390 × 844 touch run and landscape checks used emulation. Device testing, longer profiling and portal validation remain open.

- 2026-12-18 — Prepared the active terrain and course during shader warmup and measured district swaps and playback.
