# Scatter (trees and rocks)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [vegetation](vegetation.md), [terrain-material](terrain-material.md), [environment-sandbox](environment-sandbox.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/config/scatter.ts`, `src/render/environment/scatter-placement.ts`, `src/render/environment/scatter-placement.test.ts`, `src/render/environment/scatter.ts` (models: [vegetation](vegetation.md) — `vegetation-01.glb`) |

## 1. Purpose
Give the island scale and life: conifers and broadleaf trees on the meadows, boulders on rocky ground.
Placement is deterministic (same island → same forest), computed by a pure tested function. Visual only —
no collision in Stage 1 (the missile flies through trees).

## 2. Behaviour
1. **Models** (v2): the shared vegetation GLB `public/assets/models/vegetation-01.glb` ([vegetation](vegetation.md) §2): `Tree_Pine`, `Tree_Broadleaf` (real-size Blender trees) with stand-ins `Tree_Pine_Far` / `Tree_Broadleaf_Far`, and `Rock_A`. Kinds name their `node` and optional `farNode`. (v1 `scatter-01.glb` / `build_scatter_01.py` are no longer loaded.)
2. **Placement** (`scatterPlacements(hf, opts)`, pure): for each kind, a jittered grid of `spacingM` cells over the map; per cell a deterministic hash gives a candidate point, yaw, scale and an acceptance roll.
   A candidate is kept when all hold:
   - height above sea in `[minHeightM, maxHeightM]`, slope (1 − normalY of the bilinear surface) ≤ `maxSlope`;
   - distance to the launch pad centre ≥ `flatRadiusM + padClearanceM`;
   - roll < `density · tierDensity · w · clump`, where `w` is the terrain-material weight of the kind's layer (`grass` or `rock`) at that point (`terrainLayerWeights`, jitter 0) and `clump = smoothstep(clumpLow, clumpHigh, noise01(x/λ, z/λ))` (seeded `createNoise2D`; λ = `clumpWavelengthM`, 0 = no clumping) so trees grow in groves with clearings.
   Output per instance: kind, x, y (ground height − `sinkM`·scale), z, yaw, scale. Same input → identical output.
3. **Rendering**: one `InstancedMesh` per mesh primitive of each kind's full model and of its stand-in; at every refill trees within `VEGETATION_LEVELS[vegetation].lodDistanceM` of the focus go to the full model, the rest to the stand-in (`splitByDistance`); vegetation materials sway in the wind (vegetation.md §3); per-instance colour jitter (± `colorJitter` brightness). Shadows cast only where `SCATTER_LEVELS[vegetation].castShadows`; all receive shadows.
4. **Quality** follows the player's `graphics.vegetation` option: `off` (low preset) → no scatter at all (the model is not even loaded); other levels are density multipliers. Changing any other graphics option does not rebuild the scatter.
5. Loaded asynchronously by the environment; the game starts without it and it pops in when ready. Load failure → warning, no scatter.

## 3. Parameters
Mirrored in `src/config/scatter.ts`.

| Kind | layer | spacingM | density | height m | maxSlope | scale | sinkM |
|---|---|---|---|---|---|---|---|
| pine | grass | 9 | 0.45 | 6 – 440 | 0.22 | 0.85 – 1.25 (of 16 m) | 0.3 |
| broadleaf | grass | 12 | 0.3 | 4 – 260 | 0.16 | 0.85 – 1.2 (of 12 m) | 0.3 |
| rock | rock | 14 | 0.35 | 3 – 260 | 0.6 | 0.6 – 2.2 | 0.4 |

clumpWavelengthM: pine 260 · broadleaf 170 · rock 0 (uniform).

| Name | Value | Notes |
|---|---|---|
| padClearanceM | 25 | m beyond the pad's flat radius |
| colorJitter | 0.12 | brightness ± |
| density by vegetation off / low / medium / high / ultra | 0 / 0.35 / 0.6 / 1 / 1.5 | presets: low→off, medium→low, high→medium, ultra→ultra |
| castShadows | ultra only | |
| maxInstances (all kinds, densest level) | ≤ 6000 | budget check (test, shipped Island 01). Density 1: 3540 instances ≈ 250k triangles; ultra 1.5: 3340 + 1197 + 737 = 5274 ≈ 372k triangles |
| clumpSeed / clumpLow / clumpHigh | 7331 / 0.42 / 0.62 | |

## 4. Interfaces
- `scatterPlacements(hf, { seaLevelM, launchPad, kinds, padClearanceM, tierDensity, layers, clump }) → ScatterInstance[]` (pure, `src/render/environment/scatter-placement.ts`).
- `createScatterLayer(world, focus, loadModels) → { group, setQuality(g), update(focus), dispose() }` (`src/render/environment/scatter.ts`); `loadModels` is the shared vegetation loader (`vegetation-models.ts`), disposed by the environment.

## 5. Rendering / Assets
v2 models: see [vegetation](vegetation.md) §2 (pine 2898 tris, broadleaf ≈ 1660, stand-ins 12, rock 80). Only trees within the detail distance (90 – 260 m by level) use the full model, so most of the forest costs 12 triangles per tree. (v1: 66 – 80-triangle flat-shaded models, 21 KB GLB.) All instances are drawn (no distance culling), so draw distance is limited only by the haze.

## 6. Out of scope
Collision with trees, octahedral impostors, buildings. (Wind, stand-ins and ground cover moved into [vegetation](vegetation.md).)

## 7. Acceptance criteria
- [x] Deterministic; nothing inside the pad clearance, under water, above max slope (tests)
- [x] Trees only where grass weight > 0, rocks only where rock weight > 0 (tests)
- [x] Tier density 0 → no instances; high stays within the instance budget (tests)
- [x] Browser (medium/high): forests on the meadows, boulders on the slopes; low: none

## Changelog
- 2026-12-11 — draft (terrain-authoring §9 step 5)
- 2026-12-11 — implemented. The first density gave 8.5k instances on Island 01 → added noise clumping (groves + clearings) and lowered tree densities to stay ≤ 4000. Tests run on the shipped island asset. Verified in the browser.
- 2026-12-11 — density/shadows now keyed by the player's `vegetation` option (`SCATTER_LEVELS`) instead of the preset tier.
- 2026-12-11 — ultra vegetation 1.5× (with tree shadows); maxInstances 6000.
- 2026-12-12: 10 km map — camera-centred 250 m tiles placed lazily (4/frame), distance thinning (near/d)² to farM, per-level near/far/maxInstances (low 200/1200/2000, medium 250/1600/3500, high 300/2000/5500, ultra 320/2500/8000); heights pine ≤440, broadleaf ≤260, rock ≤640. fps not yet re-measured.
- 2026-12-12 — v2: models from the shared `vegetation-01.glb` (real-size Blender trees), full model near / crossed-card stand-in far (`farNode`, `splitByDistance`), wind sway; scale ranges retuned; `modelUrl` removed from `ScatterConfig`.
