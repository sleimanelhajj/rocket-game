# Terrain updates during loading

| Field | Value |
|---|---|
| Status | implemented |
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

- 2026-12-18 — Updated cached terrain in place. Verified unchanged positions, normals, material weights and drainage against freshly built tiles. All 70 terrain, streaming and loading tests passed.

- 2026-12-18 — Specified the in-place sediment update.

## Campaign warmup

Owner files: `src/game/app.ts`, `src/render/effects/warm-scene.ts` and its tests. Frame the campaign launch position, prepare the resident terrain and seed the course at zero elapsed time before compiling the scene. Avoid loading visible optional geometry synchronously. A failed compile must restore visibility.

- 2026-12-18 — In an isolated Chrome trial before the opening was replaced, preparing the campaign camera, terrain and course before compilation brought the longest observed frame gap from 521–606 ms to 297 ms. The first visible render callback took 85 ms versus 189–211 ms before. This motivated the checked-in warmup order. See the [city build sample](performance.md#city-build-measurements) for the latest gameplay sequence with film playback.
