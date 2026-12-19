# Portable campaign build

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `scripts/runtime-delivery.ts`, `vite.config.ts`, `src/core/runtime-assets.ts`, `src/core/packed-asset.ts`, `src/config/graphics.ts`, `src/render/environment/scatter-placement.ts`, `src/render/environment/terrain-atlas.ts`, `src/render/environment/packed-model.ts`, `src/game/app.ts`, `src/game/loading.jpg`, `src/main.css`, `src/core/runtime-delivery.test.ts` |

## Behaviour

- Show a locally recorded campaign frame during shader preparation. Reuse the landscape cover documented in the [release review](release-review.md) and [asset register](../../assets/CREDITS.md).

- Keep the production folder below 50,000,000 bytes. Resolve assets relative to the HTML. Emit only the Medium texture derivative where available, then High or the original. Ship binary geometry and fallback height data once in gzip form. Retry failed packs once and support missing native gzip with Three's bundled decoder. Preserve source exports for development.
- On first launch select Low for touch, up to four logical processors or up to 4 GiB reported memory. Select Medium for five or six processors, otherwise High. Ignore missing hints and respect saved settings.
- Give optional terrain readbacks a separate frame window after network completion to avoid simultaneous canvas copies. Preserve startup previews.
- Fill mapped forests on Medium and higher by increasing broadleaf acceptance. Preserve clearings, exclusions and instance caps.
- Preload the campaign fleet and launcher alongside the terrain contact field. Exclude the retired WX17 upgrades. Fingerprint intro.webm when the export is present.

- Include the runtime dependency notices in the distribution root. Track shipped media and source records in [the campaign register](../../assets/CREDITS.md).

- During flight defer new optional terrain readbacks and civilian geometry jobs. Keep pending target models, effect sheets and other refinements moving. Resume on the pad or after the impact presentation.

## Earlier production sample

Fresh headless Chrome 159 on local preview, 1280 × 720, 32 logical processors, 16 GiB browser hint. With the film skipped, the menu mark arrived at 0.87 s and launch controls were visible by 2.80 s, including a 200 ms test delay. Resource Timing reported 3.57 MB completed by then. The first Space input at 3.01 s overlapped a 1.75 s animation frame gap. A new player may still see a pause before lift-off. The full woodland and village packs stayed deferred through impact. The next 277 frame intervals after the gap had a 95th percentile of 18.2 ms. The starter travelled 114 m and earned $11. No HTTP or page errors were recorded.

An earlier run with the complete opening and background warm-up reached controls in 10.19 s including the nine-second broadcast. These are individual local samples. Browser frame cadence does not measure GPU time. Public hosting, slower physical devices, live ads and cross-device accounts have not been verified.

## Smaller terrain uploads
Owner files also include scripts/pack-terrain.py, src/render/environment/{terrain-material,highland-sky-range,terrain-atlas,terrain-atlas.test}.ts and src/game/starter-surface.ts.
- Build 512 px terrain layers and a 768 px relief layer for release instead of 1024 and 1536. Halve each dimension of the packed WebP data, filtering the data planes separately. Keep the full authoring set and original starter scans intact. Require all eleven release layers together below 7 MB.
- Begin fetching starter surfaces alongside models and the graphics context. Give a ready model batch up to 650 ms extra to get the starter surface into shader warmup. Slow starters upgrade after compile as before. Never hold controls for the full scans. Defer optional high-resolution terrain readbacks in flight.


## First launch readiness
Prepare the campaign pad and course before shader compilation. Show Play and the locked Sandbox for a fresh player. Keep flight input disabled during the [opening](opening-film.md), which is fetched on Play only when the film is due. Allow Escape to skip the intro. A returning player can continue to use the menu during warmup. Owner files include src/game/intro.ts, src/game/player-input.ts and src/game/app.ts.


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

## Changelog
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
