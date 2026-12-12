# Missile & Launcher Views

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [asset-pipeline](asset-pipeline.md), [flight-model](flight-model.md) |
| Owner files | `src/render/missile/**`, `src/config/missile-visuals.ts`, models `public/assets/models/{mk1-dart,launcher-01}.glb`, sources `assets-src/` |

## 1. Purpose
Draws the missile (with engine flame) and the launcher from sim state.

> Models are designed in Blender (asset-pipeline.md) and loaded as GLB (`tomahawk.glb`, `launcher-01.glb`; `mk1-dart.glb` is no longer loaded). The code-built placeholder is kept only as a fallback if loading fails.

## 2. Interfaces
- `MissileView { object, debris, update({ snapshot, throttle, engineOn, visible, timeS, propulsion?, boosterAttached? }), exhaust(), setEffectsTier(), reset(), dispose() }` — staging: [missile-tomahawk](missile-tomahawk.md) §2
- `LauncherView { object, dispose() }` — rail aligned with the launch pose.
- GLB version must provide: forward +Z, origin at centre of mass, empty `socket_exhaust` at the cruise nozzle and `socket_booster` at the booster nozzle, separate named part meshes. Required nodes (Tomahawk): `nose, body, tailcone, nozzle, wings, fins, intake, booster, socket_exhaust, socket_booster`.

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

## Changelog
- 2026-12-09 — placeholder implemented
- 2026-12-09 — Blender GLB models (Mk1 Dart, Launcher 01) + loader/factory; placeholder kept as load-failure fallback
- 2026-12-11 — exhaust replaced by the layered HDR flame + engine light ([rocket-effects](rocket-effects.md)); `flameMaxLengthM`/`flameRadiusM` removed from `MISSILE_VISUALS`; views gained `exhaust()` and `setEffectsTier()`
- 2026-12-11 — model switched to the true-scale Tomahawk (`tomahawk.glb`); new node contract with `booster` + `socket_booster`; booster hidden at separation and a copy falls (`debris`); launcher re-exported for 45° / 3.6 m and the 6.25 m missile; placeholder resized to Tomahawk proportions
