# Tactical Missile Launcher — Documentation (Source of Truth)

> Standalone offers both campaigns immediately. CrazyGames unlocks drones after Voss. Victory unlocks Sandbox everywhere. The original workshop, optional practice, island course,
> career and replay support five rockets and six drones with Blender exteriors and fictional arcade handling. See the [stage record](stages/stage-01-flight-sandbox.md) and [exterior research](research/campaign-exteriors.md).

[Highland environment, streaming and asset register](highland-environment.md) covers Phase 2 artwork, licenses, build steps and review captures.

## Rule #1: Docs are the source of truth

- Every part of the game (each system, entity, setting, environment, UI screen) has **one MD spec file**.
- **Code follows the spec.** If code and spec disagree, the spec wins — fix the code, or update the spec *first* (with a changelog line) and then change the code.
- No feature is implemented without a spec. No tuning value lives only in code — it lives in the spec (and later in a config file generated from / mirrored by the spec).
- Specs are written for both humans and AI agents: concrete numbers, units, and acceptance criteria. No vague "feels good".

## Folder layout

| Folder | Purpose |
|---|---|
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
| [Highlands campaign and fleet](specs/campaign-flight.md) | implemented | 1 | `src/game/{app,intro}.ts`, `src/render/missile/fleet.ts`, `assets-src/blender/build_campaign.py` |
| [Drone departures, turn response and airstrip](specs/drone-departures.md) | verified locally | 2 | `src/{config/drone-airframes,sim/arc-run,render/environment/drone-runway,game/app}.ts`, `assets-src/blender/build_drone_runway.py` |
| [Metric chase framing](specs/drone-framing.md) | verified locally | 2 | `src/render/camera/{drone-framing,flight-views}.ts` |
| [Campaign chooser](specs/campaign-chooser.md) | verified locally | 1–2 | `src/game/{arc-session,career,campaign-save}.ts`, `src/ui/screens/main-menu.tsx` |
| [Drone Campaign](specs/desert-front.md) | verified locally | 2 | `src/game/{app,chapter-loader,player-input}.ts`, `src/game/drone-range.test.ts` |
| [Fleet and vehicle prices](specs/drone-catalog.md) | tested | 2 | `src/config/{career,finale,target-course,progression}.ts` |
| [Campaign switching](specs/drone-session.md) | tested | 2 | `src/game/{arc-session,career,campaign-save}.ts` |
| [Shared workshop](specs/drone-workshop.md) | verified locally | 2 | `src/ui/screens/{garage,payload,play-modes}.tsx` |
| [FPV, Shahed and Reaper](specs/desert-fleet.md) | verified locally | 2 | `assets-src/blender/build_desert_fleet.py`, `public/assets/models/desert-fleet.glb` |
| [Final three aircraft](specs/desert-stealth.md) | verified locally | 2 | `assets-src/blender/build_desert_stealth.py`, `public/assets/models/desert-stealth.glb` |
| [Camera and release](specs/desert-chase.md) | verified locally | 2 | `src/render/missile/{drone-fleet,missile-view,fleet}.ts` |
| [Drone replay](specs/drone-replay.md) | tested | 2 | `src/game/flight-presentation.ts` |
| [Drone audio](specs/drone-sound.md) | tested | 2 | `src/game/run-audio.ts` |
| [Combined save](specs/drone-portal.md) | simulated | 2 | `src/game/{campaign-save,portal.test}.ts` |
| [Campaign playability](specs/campaign-playability.md) | implemented | 1 | `src/config/campaign-regions.ts`, `src/game/{arc-session,player-input}.ts`, `src/ui/screens/flight-guidance.ts` |
| [Optional $10 route rings](specs/sky-rings.md) | verified locally | 1 | `src/sim/sky-rings.ts`, `src/game/{arc-session,career}.ts`, `src/ui/hud/career-hud.tsx`, `src/ui/screens/garage.tsx` |
| [Gold hoop rendering](specs/ring-view.md) | verified locally | 1 | `src/render/environment/sky-rings.ts` |
| [Seven defended missions and early warning](specs/base-defence.md) | verified locally | 1 | `src/sim/{base-defence,arc-run}.ts`, `src/game/arc-session.ts`, `src/ui/hud/career-hud.tsx` |
| [Interceptor flyby](specs/base-defence-view.md) | verified locally | 1 | `src/render/environment/base-defence-view.ts`, `src/game/app.ts` |
| [Five escalating approach whistles for live flight and replay](specs/approach-sound.md) | verified locally | 1 | `src/game/{approach-cue,approach-sound,run-audio,run-audio-mixer}.ts` |
| [Impact craters](specs/impact-craters.md) | implemented | 1 | `src/sim/world/craters.ts`, `src/render/environment/{crater-geometry,terrain-lod-mesh}.ts`, `src/game/arc-session.ts` |
| [Sandbox and city editor](specs/play-modes.md) | implemented | 1 | `src/config/{scenarios,sandbox-layout}.ts`, `src/game/arc-session.ts`, `src/ui/screens/play-modes.tsx` |
| [Portable build, quality selection and measured frame costs](specs/performance.md) | implemented | 1 | `scripts/runtime-delivery.ts`, `scripts/pack-terrain.py`, `src/core/runtime-assets.ts`, `src/game/{starter-surface,app}.ts`, `src/render/environment/city-fractures.ts` |
| [Startup resource hints](specs/runtime-preload.md) | implemented | 1 | `scripts/runtime-delivery.ts`, `src/core/runtime-delivery.test.ts` |
| [CrazyGames, cloud saves and rewards](specs/portal.md) | implemented locally | 1 | `src/config/distribution.ts`, `src/game/{portal,career}.ts` |
| [CrazyGames video ad eligibility](specs/portal-ads.md) | verified locally | 1 | `src/game/{app,arc-session,portal}.ts`, `src/ui/screens/garage.tsx` |
| [Tech stack](specs/tech-stack.md) | approved | 0 | — |
| [Art & 3D asset pipeline](specs/asset-pipeline.md) | approved | 0 | — |
| [Architecture](specs/architecture.md) | approved | 1 | — |
| [Coding standards & workflow](specs/coding-standards.md) | approved | 1 | — |
| [Core (loop, events, math, contracts)](specs/core.md) | implemented | 1 | `src/core` |
| [Environment (14.8 km campaign island, weather, roads and altitude-aware shadows)](specs/island-environment.md) | implemented | 1 | `src/sim/world`, `src/render/environment` |
| [Renderer (adaptive drawing buffer)](specs/renderer.md) | implemented | 1 | `src/render/core` |
| [Control upgrades, independent fin animation and part loss](specs/career-cosmetics.md) | archived | 1 | `src/render/missile/career-cosmetics.ts` |
| [Distance Run (high-speed mouse and WASD steering, coasting, descent animation, course contacts and altitude)](specs/arc-run.md) | implemented | 1 | `src/sim/arc-run.ts`, `src/config/arc-run.ts`, `src/config/progression.ts`, `src/game/arc-session.ts` |
| [Standalone scout and CrazyGames recon vehicle](specs/scout.md) | implemented | 1 | `assets-src/blender/build_scout.py`, `src/render/environment/scout.ts` |
| [Moving scout and valley truck](specs/truck-motion.md) | implemented | 1 | `src/sim/world/{course-roads,target-course}.ts` |
| [Command room briefing](specs/command-film.md) | implemented | 1 | `assets-src/blender/build_command.py`, `scripts/command.py` |
| [Scout briefing](specs/scout-film.md) | implemented | 1 | `assets-src/broadcast/scout.mjs`, `scripts/command.py` |
| [First Play and 12 km return flight](specs/opening-route.md) | implemented | 1 | `src/game/{app,intro,opening-route}.ts`, `src/render/camera/opening-route.ts` |
| [Island offensive, mission previews and fortress](specs/island-offensive.md) | implemented | 1 | `src/game/{app,arc-session}.ts`, `src/render/environment/fortress.ts`, `src/ui/screens/{payload,garage,target-list}.tsx` |
| [Loading cover, mission soundtracks and Last Stand](specs/last-stand.md) | implemented | 1 | `index.html`, `src/game/{loading.jpg,app.ts,intro.ts,mission-media.test.ts}`, `src/config/finale.ts`, `src/render/environment/finale.ts`, `assets-src/broadcast/`, `scripts/mission-sound.py` |
| [Campaign pacing, vehicle costs and reward simulations](specs/campaign-pacing.md) | implemented | 1 | `src/config/career.ts`, `src/game/campaign-pacing.test.ts` |
| [Headquarters and research center films](specs/research-films.md) | implemented | 1 | `assets-src/broadcast/city-films.mjs`, `scripts/city-films.mjs` |
| [Map revision 4 and saved damage migration](specs/map-migration.md) | implemented | 1 | `src/game/{campaign-save,map-migration.test}.ts` |
| [Commander objectives, collapse camera and mission films](specs/ground-campaign.md) | implemented | 1 | `src/game/{app,intro}.ts`, `assets-src/broadcast/intel.js` |
| [Eleven cities, 2,714 destructible buildings and cross-island roads](specs/city-sites.md) | implemented | 1 | `src/config/city-sites.ts`, `src/sim/world/structure-contact.ts` |
| [City meshes and Blender skyscrapers](specs/city-art.md) | implemented | 1 | `assets-src/blender/build_city.py`, `public/assets/models/city.glb` |
| [Pocket parks](specs/city-gardens.md) | implemented | 1 | `src/render/environment/city-gardens.ts` |
| [District visibility, stationary pedestrians and workshop preview](specs/city-view.md) | implemented | 1 | `src/render/environment/city-{view,walkers}.ts`, `src/ui/screens/target-list.tsx` |
| [Terrain refresh and launch preparation](specs/loading-stalls.md) | implemented | 1 | `src/render/environment/terrain-surface.ts`, `src/render/effects/warm-scene.ts` |
| [Opening film with synchronized radar hit and extended dialogue](specs/opening-film.md) | implemented | 1 | `assets-src/broadcast/`, `src/game/intro.ts`, `scripts/intro.py` |
| [Marshal Voss narration, vocal tremor and soundtrack](specs/broadcast-audio.md) | implemented | 1 | `assets-src/audio/{narrator,broadcast}.py` |
| [23 objectives from the scout to the 12 km fortress](specs/target-course.md) | implemented | 1 | `src/config/{airfield,target-course}.ts`, `src/sim/world/{target-course,course-roads}.ts`, `src/render/camera/course-marker.ts`, `src/ui/hud/target-marker.tsx` |
| [Two aircraft hangars and an extended runway](specs/maintenance-bay.md) | implemented | 1 | `assets-src/blender/{build_course_01,course_maintenance}.py`, `src/render/environment/airfield-view.ts` |
| [Airfield and maintenance briefing films](specs/airfield-films.md) | implemented | 1 | `assets-src/broadcast/{airfield.js,render.mjs}`, `scripts/mission-sound.py`, `src/config/mission-media.ts` |
| [Radar, hangar and headquarters collapses](specs/signature-collapse.md) | implemented | 1 | `src/render/environment/{building-breakup,signature-collapse,headquarters-lights}.ts`, `src/render/camera/signature-impact.ts` |
| [Shared road texture, scenery, building breakup and Blender export](specs/course-art.md) | implemented | 1 | `assets-src/blender/build_course_01.py`, `assets-src/blender/course_*.py`, `public/assets/models/course-01.glb`, `src/render/environment/{course-view,road-surface,building-breakup}.ts` |
| [Post-flight peaks](specs/flight-history.md) | implemented | 1 | `src/game/flight-history.ts`, `src/ui/screens/garage.tsx` |
| [Final three missions](specs/endgame.md) | implemented | 1 | `src/game/{arc-session,app,endgame-session.test}.ts`, `src/sim/world/building-damage.ts` |
| [Voss radio calls](specs/boss-radio.md) | implemented | 1 | `assets-src/audio/{boss_radio,broadcast,narrator}.py`, `src/game/intro.ts` |
| [Sandbox terrain and rendering](specs/sandbox-site.md) | implemented | 1 | `src/sim/world/sandbox-site.ts`, `src/render/environment/sandbox-view.ts` |
| [CrazyGames Basic package and local submission media](specs/release-review.md) | media and build reviewed locally, submission on hold | 1 | `scripts/runtime-delivery.ts`, `src/game/portal.ts`, `assets/CREDITS.md`, `src/game/loading.jpg` |
| [Basic package asset and voice provenance](specs/asset-review.md) | audited, publisher confirmation pending | 1 | `assets/CREDITS.md`, `docs/specs/asset-review.md` |
| [Content and PEGI review](specs/content-review.md) | reviewed locally, portal review pending | 1 | `docs/specs/content-review.md`, `src/config/career.ts`, `src/ui/screens/vehicle-label.test.tsx` |
| [WX-17 Blender artwork](specs/distance-hero.md) | archived | 1 | `assets-src/distance-hero.blend`, `assets-src/blender/build_distance_hero.py` |
| [PBR authoring](specs/hero-materials.md) | archived | 1 | `assets-src/textures/distance-hero/` |
| [Startup delivery](specs/startup-delivery.md) | implemented | 1 | `src/game/startup-downloads.ts`, `scripts/build-startup.mjs` |
| [Visual review](specs/distance-art-review.md) | implemented | 1 | `scripts/hero-review.mjs`, `scripts/round-check.mjs` |
| [Wind Pass range art, review and playback checks](specs/range-presentation.md) | implemented | 1 | `src/game/app.ts`, `assets-src/blender/build_range_art.py`, `scripts/round-check.mjs` |
| [Flight sound, fleet whistles, 15 blast mixes, weather and mute](specs/run-audio.md) | implemented | 1 | `src/game/run-audio.ts` |
| [Distance Run Mach crossing and sustained speed streaks](specs/speed-effects.md) | implemented | 1 | `src/render/effects/{speed-effects,speed-wake}.ts` |
| [Release-specific campaign career (8–40 impact levels, distance income and $2,222 in first clears, reset and undo, five-rocket practice and migration)](specs/career.md) | implemented | 1 | `src/config/{career,target-course}.ts`, `src/game/career.ts`, `src/game/arc-session.ts` |
| [Controls (Mouse or WASD steering, wheel roll and touch steering)](specs/controls.md) | implemented | 1 | `src/config/bindings.ts`, `src/input`, `src/game/player-input.ts` |
| [Camera (pad, chase, pullback and scaled impact shake)](specs/camera.md) | implemented | 1 | `src/render/camera` |
| [UI kit](specs/ui-kit.md) | implemented | 1 | `src/ui/components`, `src/ui/theme` |
| [HUD (View menu, cockpit gauges, touch feedback, markers and flight warnings)](specs/hud.md) | implemented | 1 | `src/ui/hud` |
| [Workshop purchases, previews, results, replay and settings](specs/screens.md) | implemented | 1 | `src/ui/screens` |
| [Settings (v6 migration, steering selection, wheel roll and graphics overrides)](specs/settings.md) | implemented | 1 | `src/game/settings` |
| [Game composition, recorded vehicle audio and practice](specs/game-composition.md) | implemented | 1 | `vite.config.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/game/session` |
| [Impact replay and rubble](specs/replay-impact.md) | implemented | 1 | `src/game/{app,flight-presentation,replay-impact}.ts`, `src/render/camera/{replay-impact,signature-impact}.ts`, `src/render/effects/rocket-effects.ts` |
| [Flight presentation, camera and recorded sound](specs/flight-presentation.md) | implemented | 1 | `src/game/flight-presentation.ts`, `src/config/flight-options.ts`, `src/render/camera/flight-views.ts`, `src/ui/hud/flight-options.tsx` |
| [Persistent fallen trees, building damage and rubble](specs/building-damage.md) | implemented | 1 | `src/sim/world/building-damage.ts`, `src/render/environment/{settled-buildings,tree-strikes}.ts`, `src/game/campaign-save.ts` |
| [Civilian scenery, shared lanes and landmarks](specs/civilian-scenery.md) | implemented | 1 | `assets-src/blender/build_civilian_01.py`, `public/assets/models/civilian-01.glb`, `src/render/environment/civilian-*.ts` |
| [Daylight, clouds and changing weather](specs/sky-weather.md) | implemented | 1 | `src/config/sky-weather.ts`, `src/render/environment/{sky-weather,weather-effects}.ts` |
| [Terrain authoring (Blender height maps and Distance Run worker)](specs/terrain-authoring.md) | implemented | 1 | `assets-src/blender`, `src/sim/world/heightmap-asset.ts`, `src/sim/world/heightfield.ts`, `src/game/load-terrain.ts`, `src/game/load-distance-world.ts`, `src/game/distance-relief.worker.ts` |
| [Terrain erosion (valleys + surface masks)](specs/terrain-erosion.md) | implemented | 1 | `src/sim/world/terrain-erosion.ts`, `src/sim/world/terrain-masks.ts`, `src/config/terrain-erosion.ts`, `scripts/erode-terrain.ts` |
| [Terrain LOD, grouped course tiles and height bounds](specs/terrain-lod.md) | implemented | 1 | `src/render/environment/{terrain-lod*,terrain-overview}.ts`, `src/config/terrain-lod.ts` |
| [Terrain material, distant skyline culling and ground detail](specs/terrain-material.md) | implemented | 1 | `src/render/environment/terrain-*`, `src/render/environment/highland-sky-range.ts`, `src/render/environment/detail-normal.ts`, `src/config/terrain-material.ts`, `public/assets/textures/terrain` |
| [Ocean (waves, depth colour, shore foam & outer surf)](specs/ocean.md) | implemented | 1 | `src/render/environment/ocean-waves.ts`, `src/render/environment/water-depth.ts`, `src/render/materials/material-factory.ts`, `src/config/ocean.ts` |
| [Atmosphere (valley haze, moving sun and layered clouds)](specs/atmosphere.md) | implemented | 1 | `src/render/environment/atmosphere*.ts`, `src/config/atmosphere.ts`, `src/config/clouds.ts` |
| [Tree and rock visibility, unchanged buffers and tile budgets](specs/scatter.md) | implemented | 1 | `src/render/environment/scatter*.ts`, `src/config/scatter.ts` (models from vegetation-01.glb) |
| [Vegetation, camera-only meadow updates and clearance](specs/vegetation.md) | implemented | 1 | `assets-src/blender/build_vegetation_01.py`, `public/assets/models/vegetation-01.glb`, `src/config/vegetation.ts`, `src/render/environment/{vegetation-models,vegetation-lod,tree-clearance,wind,ground-cover,ground-cover-placement}.ts` |
| [Rocket effects (white exhaust, ground shockwave and radius-scaled impacts)](specs/rocket-effects.md) | implemented | 1 | `src/render/effects` including `ground-shockwave.ts`, `ground-impact.ts` and `impact-billows.ts`, `src/render/missile/exhaust-flame.ts`, `src/config/effects.ts` |
| [Vehicle views, pad angle preview and replay animation](specs/missile-view.md) | implemented | 1 | `src/render/missile`, `public/assets/models`, `assets-src/` |
| [Graphics settings (adaptive resolution, presets and benchmarks)](specs/graphics-settings.md) | implemented | 1 | `src/render/core/adaptive-resolution.ts`, `src/game/perf.ts`, `src/config/graphics.ts`, `src/ui/screens/graphics-settings.tsx`, `src/game/settings/settings-schema.ts` |

## Playtest notes

[Distance Run pacing and engagement proposals](research/distance-run-engagement.md) compares automated playthroughs and proposes the next playtest. The proposals are outside the implemented specs.
