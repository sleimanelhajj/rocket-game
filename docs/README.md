# Tactical Missile Launcher — Documentation (Source of Truth)

> **Tactical Missile Launcher**. An original web-based 3D game: launch a missile, pilot it in flight,
> evade air defenses, hit the target, earn money, upgrade, and progress through military eras.

## Rule #1: Docs are the source of truth

- Every part of the game (each system, entity, setting, environment, UI screen) has **one MD spec file**.
- **Code follows the spec.** If code and spec disagree, the spec wins — fix the code, or update the spec *first* (with a changelog line) and then change the code.
- No feature is implemented without a spec. No tuning value lives only in code — it lives in the spec (and later in a config file generated from / mirrored by the spec).
- Specs are written for both humans and AI agents: concrete numbers, units, and acceptance criteria. No vague "feels good".

## Folder layout

| Folder | Purpose |
|---|---|
| [`stages/`](stages/README.md) | Development stages (roadmap). Each stage = scope, deliverables, acceptance criteria. |
| [`specs/`](specs/) | One file per game part (missile, environment, camera, controls, settings, …). The "what". |
| [`research/`](research/) | Research reports that informed decisions. Reference only — **not** source of truth. |
| `decisions/` *(later)* | Architecture Decision Records (ADR) for big choices (engine, physics, …). |

## Spec file conventions

Every spec in `specs/` uses [`specs/_TEMPLATE.md`](specs/_TEMPLATE.md):

- **Status**: `draft` → `approved` → `implemented` → `verified`
- **Stage**: the stage that introduces it
- **Units**: SI — meters, seconds, kilograms, radians internally (degrees allowed in docs if labelled)
- **Coordinate system**: right-handed, **+Y up**, 1 unit = 1 meter. Models face **+Z** (glTF convention); cameras look down −Z (Three.js default). See [asset-pipeline](specs/asset-pipeline.md).
- **Parameters** in tables: name · value · unit · range · notes
- **Acceptance criteria**: checklist that can be tested
- **Changelog** at the bottom

## Spec index

| Spec | Status | Stage | Built by |
|---|---|---|---|
| [Game overview and title](specs/game-overview.md) | title implemented, roadmap draft | 0 | `index.html`, `src/ui/screens/main-menu.tsx` |
| [Highland Drive, sky rings and scenery](specs/highland-drive.md) | implemented | 1 | `src/game/highland.ts`, `src/game/drive.tsx`, `src/game/sky-rings.ts` |
| [Tech stack](specs/tech-stack.md) | approved | 0 | — |
| [Art & 3D asset pipeline](specs/asset-pipeline.md) | approved | 0 | — |
| [Architecture](specs/architecture.md) | approved | 1 | — |
| [Coding standards & workflow](specs/coding-standards.md) | approved | 1 | — |
| [Core (loop, events, math, contracts)](specs/core.md) | implemented | 1 | `src/core` |
| [Missile baseline](specs/missile-baseline.md) | implemented | 1 | `src/config/missiles.ts` |
| [Flight model](specs/flight-model.md) | implemented | 1 | `src/sim/flight`, `src/sim/missile` |
| [Environment (two islands, weather, roads and altitude-aware shadows)](specs/environment-sandbox.md) | implemented | 1 | `src/sim/world`, `src/render/environment` |
| [Renderer (adaptive drawing buffer)](specs/renderer.md) | implemented | 1 | `src/render/core` |
| [Control upgrades, independent fin animation and part loss](specs/career-cosmetics.md) | implemented | 1 | `src/render/missile/career-cosmetics.ts` |
| [Distance Run (speed-based steering, coasting, descent animation, course contacts and altitude)](specs/arc-run.md) | implemented | 1 | `src/sim/arc-run.ts`, `src/config/arc-run.ts`, `src/config/progression.ts`, `src/game/arc-session.ts` |
| [Distance Run course, truck routes, first clears and lower awards for 5–10](specs/target-course.md) | implemented | 1 | `src/config/target-course.ts`, `src/sim/world/{target-course,course-roads}.ts`, `src/render/camera/course-marker.ts`, `src/ui/hud/target-marker.tsx` |
| [Course roads, scenery, building breakup and Blender export](specs/course-art.md) | implemented | 1 | `assets-src/blender/build_course_01.py`, `assets-src/blender/course_*.py`, `public/assets/models/course-01.glb`, `src/render/environment/{course-view,road-surface,building-breakup}.ts` |
| [Post-flight peaks and personal-best ghost](specs/flight-history.md) | implemented | 1 | `src/game/flight-history.ts`, `src/ui/screens/garage.tsx`, `src/render/missile/flight-ghost.ts` |
| [Daily challenges, reset protection and post-course rotation](specs/daily-challenges.md) | implemented | 1 | `src/config/daily-challenges.ts`, `src/game/daily-challenges.ts`, `src/ui/screens/daily-challenges.tsx` |
| [Civil flight study and playback checks](specs/civil-flight.md) | implemented | 1 | `src/ui/screens/flight-study.tsx`, `src/render/civil/flight-scene.ts`, `scripts/check-study.mjs` |
| [New Shepard NS-13 motion, evidence and limits](specs/new-shepard-profile.md) | implemented | 1 | `src/civil/profile.ts` |
| [New Shepard exterior and materials](specs/new-shepard-art.md) | implemented | 1 | `assets-src/blender/build_new_shepard.py` |
| [NS-13 launch site](specs/new-shepard-site.md) | implemented | 1 | `src/render/civil/site.ts` |
| [Wind Pass range art, review and playback checks](specs/range-presentation.md) | implemented | 1 | `src/game/app.ts`, `assets-src/blender/build_range_art.py`, `scripts/round-check.mjs` |
| [Spatial flight sound, weather and mix controls](specs/run-audio.md) | implemented | 1 | `src/game/run-audio.ts` |
| [Distance Run speed cues and brief crossing impulse](specs/speed-effects.md) | implemented | 1 | `src/render/effects/speed-effects.ts` |
| [Career (162 upgrades, $298,380 in course bonuses, reset, practice and migration)](specs/career.md) | implemented | 1 | `src/config/{career,target-course}.ts`, `src/game/career.ts`, `src/game/arc-session.ts` |
| [Controls (bindings, steering, throttle recovery and adaptive touch travel)](specs/controls.md) | implemented | 1 | `src/config/bindings.ts`, `src/input`, `src/game/player-input.ts` |
| [Camera (pad, chase, pullback and live view distance)](specs/camera.md) | implemented | 1 | `src/render/camera` |
| [UI kit](specs/ui-kit.md) | implemented | 1 | `src/ui/components`, `src/ui/theme` |
| [HUD (View menu, cockpit gauges, touch feedback, markers and flight warnings)](specs/hud.md) | implemented | 1 | `src/ui/hud` |
| [Screens (upgrade workshop, previews, centered results, replay and settings)](specs/screens.md) | implemented | 1 | `src/ui/screens` |
| [Settings (v3 migration and graphics overrides)](specs/settings.md) | implemented | 1 | `src/game/settings` |
| [Game composition (loading, session switching, scenery, replay and practice)](specs/game-composition.md) | implemented | 1 | `vite.config.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/game/session` |
| [Flight presentation, camera options and cinematic replay](specs/flight-presentation.md) | implemented | 1 | `src/game/flight-presentation.ts`, `src/config/flight-options.ts`, `src/render/camera/flight-views.ts`, `src/ui/hud/flight-options.tsx` |
| [Civilian scenery, winding roads and landmarks](specs/civilian-scenery.md) | implemented | 1 | `assets-src/blender/build_civilian_01.py`, `public/assets/models/civilian-01.glb`, `src/render/environment/civilian-*.ts` |
| [Daylight, clouds and changing weather](specs/sky-weather.md) | implemented | 1 | `src/config/sky-weather.ts`, `src/render/environment/{sky-weather,weather-effects}.ts` |
| [Terrain authoring (Blender height maps and Distance Run worker)](specs/terrain-authoring.md) | implemented | 1 | `assets-src/blender`, `src/sim/world/heightmap-asset.ts`, `src/sim/world/heightfield.ts`, `src/game/load-terrain.ts`, `src/game/load-distance-world.ts`, `src/game/distance-relief.worker.ts` |
| [Terrain erosion (valleys + surface masks)](specs/terrain-erosion.md) | implemented | 1 | `src/sim/world/terrain-erosion.ts`, `src/sim/world/terrain-masks.ts`, `src/config/terrain-erosion.ts`, `scripts/erode-terrain.ts` |
| [Terrain LOD (chunk streaming and height bounds)](specs/terrain-lod.md) | implemented | 1 | `src/render/environment/terrain-lod*.ts`, `src/config/terrain-lod.ts` |
| [Terrain material (deferred textures, cliffs, wet sand and site clearances and stone culling)](specs/terrain-material.md) | implemented | 1 | `src/render/environment/terrain-*`, `src/render/environment/detail-normal.ts`, `src/config/terrain-material.ts`, `public/assets/textures/terrain` |
| [Ocean (waves, depth colour, shore foam & outer surf)](specs/ocean.md) | implemented | 1 | `src/render/environment/ocean-waves.ts`, `src/render/environment/water-depth.ts`, `src/render/materials/material-factory.ts`, `src/config/ocean.ts` |
| [Atmosphere (valley haze, moving sun and layered clouds)](specs/atmosphere.md) | implemented | 1 | `src/render/environment/atmosphere*.ts`, `src/config/atmosphere.ts`, `src/config/clouds.ts` |
| [Scatter (altitude culling, descent, course clearances and tile budgets)](specs/scatter.md) | implemented | 1 | `src/render/environment/scatter*.ts`, `src/config/scatter.ts` (models from vegetation-01.glb) |
| [Vegetation (wind, culling, site, village and camera clearance)](specs/vegetation.md) | implemented | 1 | `assets-src/blender/build_vegetation_01.py`, `public/assets/models/vegetation-01.glb`, `src/config/vegetation.ts`, `src/render/environment/{vegetation-models,vegetation-lod,tree-clearance,wind,ground-cover,ground-cover-placement}.ts` |
| [Rocket effects (heat shimmer, dust, ground impact and road-level secondary bursts)](specs/rocket-effects.md) | implemented | 1 | `src/render/effects` including `ground-impact.ts` and `impact-billows.ts`, `src/render/missile/exhaust-flame.ts`, `src/config/effects.ts` |
| [Vehicle views, pad angle preview and replay animation](specs/missile-view.md) | implemented | 1 | `src/render/missile`, `public/assets/models`, `assets-src/` |
| [Missile — Tomahawk (first real missile)](specs/missile-tomahawk.md) | implemented | 1 | `src/config/missiles.ts`, `src/game/session/propulsion.ts`, `src/render/missile/spent-booster.ts`, `assets-src/blender/build_tomahawk.py` |
| [Graphics settings (adaptive resolution, presets and benchmarks)](specs/graphics-settings.md) | implemented | 1 | `src/render/core/adaptive-resolution.ts`, `src/game/perf.ts`, `src/config/graphics.ts`, `src/ui/screens/graphics-settings.tsx`, `src/game/settings/settings-schema.ts` |

## Playtest notes

[Distance Run pacing and engagement proposals](research/distance-run-engagement.md) compares automated playthroughs and proposes the next playtest. The proposals are outside the implemented specs.
