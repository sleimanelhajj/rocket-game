# Missile & Launcher Views

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. The campaign-fleet GLB and the original launcher are the shipping pair. Earlier single-model nodes, finishes and reveals below describe archived artwork.
>
> Owner files include `src/render/missile/{fleet,vehicle-models,missile-view}.ts, src/game/campaign-flight.test.ts`.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [asset-pipeline](asset-pipeline.md), [Distance Run](arc-run.md) |
| Owner files | `src/render/missile/**` including `pad-art.ts`, `pad-art.test.ts` and `career-cosmetics.ts`, `src/config/missile-visuals.ts`, models `public/assets/models/{tomahawk,launcher-01}.glb`, sources `assets-src/`, `src/render/missile/{missile-view,vehicle-models.test}.ts` |

## 1. Purpose
Draws the missile (with engine flame) and the launcher from sim state.

> Models are designed in Blender (asset-pipeline.md) and loaded as GLB (`tomahawk.glb`, `launcher-01.glb`; `mk1-dart.glb` is no longer loaded). The code-built placeholder is kept only as a fallback if loading fails.

## 2. Interfaces
- `MissileView { object, debris, update({ snapshot, throttle, engineOn, visible, timeS, propulsion?, boosterAttached? }), exhaust(), setEffectsTier(), reset(), dispose() }` — staging: [hero artwork](distance-hero.md)
- `LauncherView { object, dispose() }` — rail aligned with the launch pose.
- GLB version must provide: forward +Z, origin at centre of mass, empty `socket_exhaust` at the cruise nozzle and `socket_booster` at the booster nozzle, separate named part meshes. Required WX-17 nodes: `nose, body, tailcone, nozzle, wings, fins, intake, booster, socket_exhaust, socket_booster`.

## 4. Placeholder (fallback) parameters
| Name | Value | Unit |
|---|---|---|
| lengthM | 5.56 | m |
| bodyRadiusM | 0.26 | m |
| noseLengthM | 0.78 | m |
| finSpanM / finChordM / finCount | 0.36 / 0.54 / 4 | m / m / — |

## 5. Acceptance criteria
- [x] Lathe profile spans length, closed nose, monotonic (tests)
- [x] Flame visible only with engine on and fuel; length ∝ throttle
- [x] Replaced by Blender GLB models (Mk1 Dart, Launcher 01), within triangle budgets
- [x] Missing required node → load rejected (tests: `findMissingNodes`)
- [x] Flame anchored at `socket_exhaust` position in model space (tests: `socketPositionInModel`)
- [x] `socket_rail` lands on the launch pose; launcher stays level and faces the launch heading (tests: `computeLauncherPlacement`)
- [x] Load failure → placeholders, game still starts (tests: `createVehicleViews(null, …)`)

## Distance Run presentation
Only the Distance Run copy of the Blender scene receives changes. The selected angle rotates the
upper platform artwork and player together, leaving the base planted. Use a shared visual transform,
always relative to the authored pose. Preserve it on departure and keep the platform still during flight.
Keep the default garage staging, with no accumulated offsets across retries. Blend out
the visual shift over 0.65 seconds as the character departs. The pivot on the supplied Blender
artwork is offset from the scene marker by (0, −1.24, −0.75) in model space. These display transforms must never add to scoring.
Show the purchased cosmetic layers per [career cosmetics](career-cosmetics.md).
The authoring files and original GLBs remain untouched.

## Recorded presentation

When [replaying a flight](flight-presentation.md), show the stored animation pose without spawning new detached objects, advancing live debris, or changing the live clock on seek. Reuse the existing model.

## Changelog
- 2026-12-13 — Kept the shared model and separated playback from debris creation and live timing.
- 2026-12-12 — Implemented slider-driven platform animation, return to Play and transform reset tests.
- 2026-12-09 — placeholder implemented
- 2026-12-09 — Blender GLB models (Mk1 Dart, Launcher 01) + loader/factory; placeholder kept as load-failure fallback
- 2026-12-11 — exhaust replaced by the layered HDR flame + engine light ([rocket-effects](rocket-effects.md)); `flameMaxLengthM`/`flameRadiusM` removed from `MISSILE_VISUALS`; views gained `exhaust()` and `setEffectsTier()`
- 2026-12-11 — model switched to the true-scale Tomahawk (`tomahawk.glb`); new node contract with `booster` + `socket_booster`; booster hidden at separation and a copy falls (`debris`); launcher re-exported for 45° / 3.6 m and the 6.25 m missile; placeholder resized to Tomahawk proportions
