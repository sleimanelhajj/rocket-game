# Terrain updates during loading

| Field | Value |
|---|---|
| Status | implemented and tested locally |
| Campaign owners | `src/game/app.ts`, `src/render/environment/{island-environment,island-environment.test,terrain-lod-mesh}.ts` |
| Startup owners | `src/game/{app,startup-downloads,stream-island,load-distance-world}.ts` and adjacent tests |
| Owners | `src/render/environment/{terrain-surface,terrain-smooth-geometry,terrain-material,terrain-lod-mesh,terrain-progressive.test,loading-stalls.test}.ts` |
| Related | [Portable campaign build](performance.md), [Terrain detail](terrain-lod.md) |

## Scope

The production samples include long first-flight and workshop frames. They do
not attribute those gaps to individual subsystems. One known source of redundant
CPU and upload work is the surface refresh after the optional sediment bands arrive.

Update each cached smooth tile in place. Change only drainage and material
weights at changed samples, including skirt copies. Keep the same geometry,
indices, normals, positions, and bounds. Retain the current frame budget and
fallback for custom builders. Skip GPU uploads entirely on unchanged tiles.

## Verification

Compare updated buffers byte for byte with an independently rebuilt tile at
multiple strides. Exercise both edges and interior, repeat unchanged updates,
and count geometry builds for four cached tiles. Report local CPU timings
separately from browser frame data.

## Local CPU sample

The test used four 50-cell tiles on a synthetic sloping field with every fifth
source sample changed over 31 refreshes. The four initial geometry builds
previously grew to 128 and now stay at four. A final unchanged refresh
leaves attribute versions alone. Each changed tile updates two existing
attributes, retaining the other buffers and its bounding sphere.

| Stride | Previous median (ms) | In-place median (ms) |
|---|---:|---:|
| 1 | 2.59 | 0.47 |
| 2 | 0.79 | 0.13 |
| 5 | 0.12 | 0.10 |

Reproduce with `$env:TILE_TIMING="1"` and
`node node_modules/vitest/vitest.mjs run loading-stalls --reporter=verbose --silent=false`.
These are local Node 24.22.3 measurements. Browser frame intervals, GPU upload
costs and other concurrent loading work were outside this sample.

## Changelog

- 2026-12-19 — Initialized the campaign directly without a temporary base terrain or ocean depth map.
  All 49 targeted terrain, environment, relief, launcher and pad tests passed.

- 2026-12-19 — Overlapped contact inflation, relief worker startup and graphics initialization.
  All 20 startup download, island, relief worker and starter surface tests passed.

- 2026-12-18 — Updated cached terrain in place. Verified unchanged positions, normals, material weights and drainage against freshly built tiles. All 70 terrain, streaming and loading tests passed.

- 2026-12-18 — Specified the in-place sediment update.

## Campaign warmup

Construct one environment from the course in normal play. Place the launcher,
pad marker and apron at that world's pad on the first pass. Keep the original
base island for the base benchmark. The streamed surface bands still use the
base grid to update the shared sediment mask.

Use the campaign tile layout, contact detail and eviction from the first camera
update. Wait for a bounded view before building campaign meshes. Keep the sky
centred on the focus and cover the full visible camera frustum. Test these
properties both with direct course initialization and after switching worlds.

The synthetic wide-view test initially built 36 terrain meshes before the first
camera update. Direct startup now builds none until that update. Both paths
place the pad and ocean depth scale at the same coordinates, follow the sky
focus and retain the same terrain peak. On a separate progressive grid the
25 visible tile regions and their strides match after the initial fill.

Start a single relief worker while the terrain contact file downloads. Begin
the five-second computation timeout only when the decoded grid is submitted.
Terminate the worker on every exit, including a failed grid load. Worker
failure must still produce the same terrain through synchronous generation.

Feed the contact gzip stream directly into native decompression. Count transferred
bytes before inflation and keep both idle and batch cancellation active through
consumption. Preserve the original island fallback on corrupt or missing data.
After settings load, initialize the renderer and starter textures alongside the
platform connection. Wait for the connection before reading any career or briefing
state. Release a pending connection on startup failure.

The tests delivered bytes before the final chunk, cancelled stalled transfers
and recovered the authored island from a corrupt stream. A simulated six-second
download left the worker available for the full computation deadline. The
844,891-byte contact file yielded identical heights and flow after streaming.
See [paired desktop measurements](performance.md#desktop-release-measurements) for Play, pad and impact timings.

Owner files: `src/game/app.ts`, `src/render/effects/warm-scene.ts` and its tests. Frame the campaign launch position, prepare the resident terrain and seed the course at zero elapsed time before compiling the scene. Avoid loading visible optional geometry synchronously. A failed compile must restore visibility.

- 2026-12-18 — In an isolated Chrome trial before the opening was replaced, preparing the campaign camera, terrain and course before compilation brought the longest observed frame gap from 521–606 ms to 297 ms. The first visible render callback took 85 ms versus 189–211 ms before. This motivated the checked-in warmup order. See the [city build sample](performance.md#city-build-measurements) for the latest gameplay sequence with film playback.
