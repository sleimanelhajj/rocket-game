# Stage 1 — Flight Sandbox

| Field | Value |
|---|---|
| Status | in progress — playable sandbox with Blender models; waiting on phone test |

## Goal
Prove the core feel: **one missile** launched from a launcher, piloted by the player over **one environment**,
on desktop and mobile. No targets, no enemies, no economy yet.

## Scope
- 1 baseline missile, designed in Blender (see `asset-pipeline.md`), with thrust, fuel, steering.
- 1 launcher (static), designed in Blender.
- 1 environment: terrain area (~2–4 km²), sky, sun lighting, water plane at sea level.
- Chase camera.
- Controls: keyboard/mouse (desktop) + touch (mobile).
- Minimal HUD: speed, altitude, fuel, throttle.
- Run ends on: ground/water impact or fuel out + fall → restart button.
- Debug panel to tweak flight parameters live.
- Settings: graphics presets (low/medium/high/ultra) with per-option overrides incl. clouds/fog toggles, v3 device bindings, mouse and gyro, invert Y, per-axis sensitivity and throttle modes.

## Specs to write (before code)
| Spec | File |
|---|---|
| Tech stack | `specs/tech-stack.md` |
| Missile (baseline) | `specs/missile-baseline.md` |
| Flight model | `specs/flight-model.md` |
| Environment | `specs/environment-sandbox.md` |
| Camera | `specs/camera.md` |
| Controls | `specs/controls.md` |
| HUD | `specs/hud.md` |
| Settings | `specs/settings.md` |
| Asset pipeline | `specs/asset-pipeline.md` |

## Out of scope
Targets, explosions (beyond a simple crash effect), enemies, money, upgrades, audio beyond placeholders.

## Acceptance criteria (draft)
- [ ] Runs at ≥ 60 fps desktop, ≥ 30 fps on a mid-range phone at "low".
- [x] Missile can be launched, steered, throttled; fuel depletes; behaviour matches `flight-model.md` parameters.
- [ ] Playable with keyboard/mouse and with touch only.
- [x] Crash → restart in < 2 s without page reload.
- [x] All tunable values come from config mirroring the specs.

## Progress log
- 2026-12-09 — built in parallel by 4 agents (flight, environment, input+camera, UI kit) + integration. 250 tests, typecheck, lint, build passing. Verified in browser on WebGPU and `?webgl=1`: menu → launch → fly → crash → restart.
- 2026-12-09 — Mk1 Dart + Launcher 01 designed in Blender (approved by user), exported to GLB, loaded before the menu with placeholder fallback; 267 tests passing.

## Remaining for Stage 1
- [x] Blender missile + launcher models replace placeholders (Mk1 Dart 1 372 tris, Launcher 01 2 230 tris; placeholders kept as load-failure fallback)
- [ ] Touch controls verified on a real phone; FPS measured on mid-range phone
- [ ] Debug panel for live flight tuning
- [x] Island terrain authored in Blender and loaded from a height map ([terrain-authoring](../specs/terrain-authoring.md)) — Island 01: northern ridge, gorge, west bay, hills, beaches
- [x] Rocket effects: HDR flame + bloom, smoke trail, launch blast, crash explosion/splash ([rocket-effects](../specs/rocket-effects.md))
- [x] First real missile at true scale: Tomahawk with booster separation ([missile-tomahawk](../specs/missile-tomahawk.md))
- [x] 10 km map for real-scale missiles: v2 island, chunked terrain LOD, camera-centred scatter ([terrain-authoring](../specs/terrain-authoring.md), [terrain-lod](../specs/terrain-lod.md))
- [x] Realistic terrain: erosion simulation (gullies, ridges, riverbeds) + flow/deposit masks driving rock/gravel placement ([terrain-erosion](../specs/terrain-erosion.md))
- [x] Realistic vegetation: Blender trees with painted needle/leaf/bark textures, distance stand-ins, wind sway, leaf translucency, grass + bush ground cover ([vegetation](../specs/vegetation.md)); terrain anti-tiling ([terrain-material](../specs/terrain-material.md) rule 11); GTAO ambient occlusion and desktop default High ([graphics-settings](../specs/graphics-settings.md))
- [x] Measured all 12 vegetation/AO views in browser via WebGPU queue (`?perf=1`, graphics-settings §8).
- [x] Graphics presets Low/Medium/High/Ultra + overrides (clouds, fog, bloom, …) ([graphics-settings](../specs/graphics-settings.md))
- [x] Terrain textures: CC0 sand/grass/rock/snow blended by height and slope ([terrain-material](../specs/terrain-material.md))
- [x] Terrain look refinement: detail normals ([terrain-material](../specs/terrain-material.md)), [ocean](../specs/ocean.md), [atmosphere](../specs/atmosphere.md), [scatter](../specs/scatter.md) — terrain-authoring §9
- [x] Bounded tree batches, altitude LOD, half-resolution High AO at 9 samples and fixed-view recheck (graphics-settings §8).
- [x] Longer sun shadow range, sky fill, valley fog, glare, depth shelf and secondary foam line (environment-sandbox, atmosphere, ocean).
- [x] Custom keyboard and controller maps, live pause hints, v3 migration, axes, hold/step throttle, mouse and tilt settings (controls §9). Browser verified swap, reload, pause, cancel and reset.
- [ ] Measure Medium on an actual iGPU (low-power request still selected NVIDIA Blackwell).
- [ ] Physical gamepad and phone tilt checks.
- [x] Headless Blender tree variants, dry grass and tints, wet beach, cliff strata, flow stones, launch dust and heat shimmer. Re-measured after visuals (graphics-settings §8).
- [x] 2026-12-12 verification: 504 Vitest tests, tsc, ESLint and Vite production build passed. Previewed WebGPU and forced WebGL2. Production ignores the perf query. Vite flagged a 1.08 MB minified bundle.
