# Rocket Effects (flame, glow, smoke, blast, explosion)

| Field | Value |
|---|---|
| Status | implemented, including paused impact continuity (launch in motion performance check pending) |
| Stage | 1 |
| Depends on | [missile-view](missile-view.md), [renderer](renderer.md), [flight-model](flight-model.md), [game-composition](game-composition.md) |
| Owner files | `src/config/effects.ts`, `src/render/effects/*` (`particle-pool.ts` and `rocket-effects.ts` own tier changes, with `particle-pool.test.ts` and `rocket-effects.test.ts`, plus `emitters`, `particle-layer`, `emissive`, `heat-shimmer`, `post-processing` and their tests), `src/render/missile/exhaust-flame.ts`, `src/render/missile/missile-view.ts`, `src/game/app.ts` (wiring), `src/game/session/crash-delay.ts`, `src/game/arc-session.ts`, `src/config/game.ts` |

## 1. Purpose
Make the rocket feel powerful: a bright, flickering, layered exhaust flame that lights its surroundings and glows (bloom),
a smoke trail that hangs in the air behind the missile, a dust/smoke blast at launch, and a fireball + smoke column (or a
water splash) on impact. All built in code (shaders + particles); no textures to download.

## 2. Behaviour
1. **Exhaust flame** (replaces the flat cone): two nested additive meshes at `socket_exhaust` along local −Z.
   - *Core*: short, white-yellow, near-opaque. *Plume*: longer, orange → red → transparent toward the tip.
   - Colour > 1.0 (HDR) so bloom picks it up. Length and width follow throttle (`flameLength(throttle)`, pure, tested),
     with a fast flicker (noise in the shader, time-based) of ±`flickerAmount`.
   - Shock diamonds: faint bright bands along the plume on medium/high.
   - Hidden when the engine is off.
2. **Engine light**: a warm `PointLight` at the nozzle, intensity ∝ throttle with flicker; lights the launcher, pad and
   nearby ground. Off on low.
3. **Bloom**: post-processing bloom on medium/high, run **on the emissive buffer only** (MRT `output` + `emissive`).
   Flame and fire particles write their colour as emissive (`setEmissiveNode`); everything else emits nothing, so the
   sky, sun, snow and water never glow. (A first version bloomed the whole image above a brightness threshold and
   washed the screen out around the sun.) Low renders directly (no post-processing).
   The same presenter adds **ambient occlusion** when `graphics.ambientOcclusion` is on (High/Ultra): GTAO from depth +
   view normals (MRT `normal`), half resolution, depth/normal-aware denoise, then `colour × mix(1, ao, strength)`
   (`aoFactor`, tested CPU mirror). With bloom, AO and heat shimmer off it renders directly.
4. **Smoke trail**: particles emitted at the nozzle while the engine burns.
   - Spawn count per frame = distance-based (`trailSpacingM`) + time-based minimum, with a fractional carry so the
     trail stays continuous at any speed or frame rate (`trailSpawnCount`, pure, tested).
   - Spawn positions are spread evenly along the segment travelled this frame (no gaps at 250 m/s).
   - Each puff: starts small and light grey, slightly orange-lit near the nozzle, grows, drifts up (`buoyancy`) and
     with wind, slows by drag, fades out over its lifetime.
5. **Launch blast** (on `launched`): burst of ground-hugging dust/smoke puffs spreading radially from the launcher,
   plus a short flash of fire particles and a light flash.
6. **Crash explosion** (on `crashed`):
   - ground: bright fireball particles (additive, fast expanding, short-lived), then dark smoke rising as a column,
     plus a strong light flash that decays.
   - water: white spray column + mist, no fireball.
   - outOfBounds: nothing.
7. **Particle system**: fixed-capacity pool per layer (no allocation per frame), struct-of-arrays, CPU-simulated
   (pure, tested), drawn as one instanced, camera-facing sprite mesh per layer:
   - *smoke layer*: normal alpha blending, soft round puffs with noise edges (shader, no texture).
   - *fire layer*: additive blending.
   When the pool is full the oldest particle is replaced. Puffs fade out within 2–10 m of the camera so trail puffs
   passing the chase camera never fill the screen.
   Changing settings during an impact must keep live particles visible, including while paused. Reuse the layers if
   their budget is unchanged. On resize, keep the youngest live particles that fit each layer, preserving their age,
   motion and appearance. Populate the replacement meshes immediately without advancing playback.
8. **Reset**: a new run clears all particles and lights.
9. Effects never affect the simulation (render only). They pause with the game.
10. **Crash screen delay**. The sandbox holds its camera for `GAME_CONFIG.crashScreenDelayS`
    (1.6 s). Distance Run uses the visible 2.5 s playback clock in [game composition](game-composition.md).
    Emit ground fire and smoke or water spray once, even when Structure disabled the controls.
    Preserve the final view behind the summary until the player chooses another action.
11. **Pad dust** (Medium and up). The initial blast also lifts a second ring of ochre grit, spread evenly
    in angle with seeded jitter. It rolls outward close to the surface and dissipates before the smoke.
    Reuse the smoke pool and leave its capacity unchanged. Low keeps the initial blast alone.
12. **Heat shimmer** (High and Ultra effects). Refract the scene colour in the existing presentation pass,
    before combining with bloom. Project a soft, depth-tested disc behind the nozzle, scale it with distance
    and throttle, and ripple the sampling coordinates with time. Keep HUD text unaffected. Suppress when the
    engine is off, after reset or behind the camera. Zero elapsed time freezes the ripple.

## 3. Parameters (`src/config/effects.ts`)
| Name | Value | Unit | Notes |
|---|---|---|---|
| flame.coreLengthM / plumeLengthM | 1.2 / 4.2 | m | at full throttle |
| flame.coreRadiusM / plumeRadiusM | 0.12 / 0.26 | m | |
| flame.minThrottleScale | 0.25 | — | length at idle throttle |
| flame.flickerAmount | 0.12 | — | ± length fraction |
| flame.hdrIntensity | 10 | — | emissive multiplier |
| fireIntensity | 6 | — | emissive multiplier for fire particles |
| light.intensity / distanceM | 60 / 40 | cd / m | engine light |
| light.flashIntensity | 4000 | cd | explosion flash peak |
| bloom.strength / radius / threshold | 1.1 / 0.5 / 0 | — | emissive buffer only |
| ambientOcclusion radiusM / thicknessM / distanceExponent / samples / resolutionScale / strength | 2.5 / 2 / 1.4 / 9 (Ultra 12) / 0.5 / 0.85 | m, — | GTAO + denoise |
| trail.spacingM | 1.6 | m | one puff per this distance |
| trail.minRatePerS | 30 | 1/s | |
| trail.lifeS | 4.5 | s | |
| trail.startColor / endColor | 0.8,0.77,0.74 → 0.6,0.6,0.62 | linear RGB | |
| trail.startAlpha | 0.5 | — | × throttle |
| trail.startSizeM / endSizeM | 0.5 / 7 | m | |
| trail.buoyancyMps2 | 0.6 | m/s² | |
| trail.dragPerS | 1.2 | 1/s | |
| trail.windMps | (1.5, 0, 0.5) | m/s | |
| blast.puffs / speedMps / lifeS | 60 / 14 / 3.5 | | |
| pad dust count Low / Medium / High / Ultra | 0 / 24 / 40 / 40 | puffs | |
| dust ring radius / lift | 1.5–3 / 0.18 | m | angular jitter ±0.4 of a sector |
| dust velocity radial / upward | 8–13 / 0.1–0.6 | m/s | drag 1.1/s, no buoyancy |
| dust life / diameter / opacity | 1.1–1.8 / 0.45→2.6 / 0.55 | s, m, fraction | RGB (0.48,0.31,0.15) → (0.72,0.61,0.46) |
| shimmer centre offset / radius | 3.8 / 1.35 | m | × flame scale, cruise ×0.55, radius capped at 12% of screen height |
| shimmer ripple | 2.5 | pixels | peak at full power, 12 and 17 rad/s, 23 and 17 rad per disc radius |
| explosion.firePuffs / smokePuffs | 50 / 70 | | |
| explosion.fireLifeS / smokeLifeS | 0.9 / 7 | s | |
| splash.puffs / lifeS | 70 / 2.5 | | |
| budget (total particles) | low 300 · medium 900 · high 1800 · ultra 3200 | | |
| tier features | low: no bloom, no light, no shock diamonds | | |

## 4. Interfaces
- `createRocketEffects(scene, tier)` → `{ heat, update(state, dtS), launched(pose), crashed(cause, at), reset(), setTier(tier), dispose() }`
  - `state`: nozzle world position, exhaust direction, missile velocity, throttle, engineOn.
- `createScenePresenter(renderer, scene, camera, { tier, heat, bloom, ambientOcclusion })` → `{ render(), setOptions(o), dispose() }`. The presenter samples the scene at displaced UVs only where the depth is behind the heat centre. Set `heat` from `fx.heat` at startup and after changing tiers.
- `MissileView.exhaust(outPos, outDir)` and `MissileView.setEffectsTier(tier)`; `MissileVisualState.timeS` drives flicker.
- Pure: `createParticlePool(capacity, previous?)`, `spawnParticle`, `stepParticles(pool, dt, env)`, `trailSpawnCount`, `blastParticles(rng, …)`, `explosionParticles(rng, cause, …)`, `flameLength(throttle, cfg)`.

## 5. Rendering / Assets
No new files. Sprites use `SpriteNodeMaterial` with instanced attributes (works on WebGPU and WebGL2).

## 6. Out of scope (this step)
Sound, debris meshes, scorch decals, wind from settings.

## 7. Acceptance criteria
- [x] Paused impacts survive settings changes, including a switch to Low and back. Smaller pools drop older particles first.
- [x] Tier changes update grit and shimmer, reset clears shimmer, and projection shrinks with distance (`heat-shimmer.test.ts`).
- [x] Pool: spawn, age, expire, overwrite-oldest when full, reset (tests)
- [x] Trail spawn count continuous across frame rates and speeds (tests)
- [x] Bursts: deterministic for a seed, correct counts, water → no fire (tests)
- [x] Flame length follows throttle, zero when engine off (tests)
- [x] Visible in browser: flame + glow, nozzle fire, smoke trail, launch blast, ground explosion (water splash covered by tests only)
- [ ] Low tier: no bloom / no light, still works; WebGL2 (`?webgl=1`) works
- [ ] Frame rate not visibly hurt on medium — not measurable yet: the whole game ran at ~1.5 fps during parallel environment work, with or without effects (2026-12-11)

## Changelog
- 2026-12-12 — Preserved live particles across settings changes. Tests cover bloom changes, High → Low → Ultra while paused, and particle age, motion and replacement order after resizing.
- 2026-12-12 — Specified the longer Distance Run impact sequence independently of the sandbox.
- 2026-12-12 — WebGPU preview entered flight with effects enabled. The static benchmark excludes active exhaust.
- 2026-12-12 — implemented preset-gated dust and local heat shimmer. Tests cover seeded dust, tier changes, projection, pause, engine-off and reset.
- 2026-12-12 — specified local refraction and a second dust ring with per-tier budgets.
- 2026-12-12 — cap non-Ultra GTAO at 9 samples, retaining half-resolution denoise.
- 2026-12-11 — draft
- 2026-12-11 — implemented: particle pool + emitters (tested), instanced sprite layers, two-layer HDR flame with shock diamonds and engine light, emissive-only bloom, launch blast, explosion/splash, crash-screen delay, near-camera fade
- 2026-12-11 — propulsion modes: booster = full rocket flame + smoke; cruise (turbofan) = flame ×0.22 length, ×0.6 radius, ×0.3 brightness, no light/shock/nozzle fire, trail alpha ×0.1 and size ×0.5; `boosterSeparated(at)` puff (`separation`: 14 puffs, 4 m/s, 2.2 s, 0.8→4 m). See [missile-tomahawk](missile-tomahawk.md)
- 2026-12-12 — presenter: GTAO ambient occlusion (+ denoise) behind the `ambientOcclusion` graphics option; `setBloom` → `setOptions({ bloom, ambientOcclusion })`
