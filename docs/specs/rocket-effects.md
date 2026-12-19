# Rocket Effects (flame, glow, smoke, blast, explosion)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [missile-view](missile-view.md), [renderer](renderer.md), [Distance Run](arc-run.md), [game-composition](game-composition.md) |
| Owner files | `src/config/effects.ts`, `src/render/environment/scenery-impact{,.test}.ts`, `src/render/effects/*` including `rocket-effects.ts`, `trail.ts`, `cloud-tile.ts`, `particle-layer.ts`, `particle-pool.ts`, `exhaust-radiance.ts`, `surface-response.ts`, `ground-impact.ts`, `plume-atlas.ts`, `impact-billows.ts`, `impact-detail.ts` and their tests. Integration in `src/render/missile/exhaust-flame.ts`, `src/render/missile/missile-view.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/config/game.ts`, `src/sim/arc-run.ts`, `src/sim/world/target-course.test.ts` |

## 1. Purpose
Make the rocket feel powerful: a bright, flickering, layered exhaust flame that lights its surroundings and glows (bloom),
a smoke trail that hangs in the air behind the missile, a dust/smoke blast at launch, and a fireball + smoke column (or a
water splash) on impact. The ground effect uses an original, locally baked texture atlas.

## 2. Behaviour

For a direct strike on a tower with the CityHQ briefing, pass its mission ID to the city damage renderer. The tower goes dark from top to bottom as the [floor sequence](signature-collapse.md) starts. Keep the usual shock, debris and smoke on all presets. A nearby burst, a standard office and the finale do not trigger the lighting cue.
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
   - Each puff: starts dense and warm white near the nozzle, grows, drifts up (`buoyancy`) and
     with wind, slows by drag, fades out over its lifetime.
5. **Launch blast** (on `launched`): burst of ground-hugging dust/smoke puffs spreading radially from the launcher,
   plus a short flash of fire particles and a light flash.
6. **Crash explosion** (on `crashed`):
   - Distance Run ground contact uses the layered burst in §2.13. A [course prop](target-course.md)
     can also trigger a delayed secondary burst in the same layer (§2.14).
   - An unprotected midair crossing uses bright fireball particles (additive, fast expanding, short-lived), then dark smoke rising as a column,
     plus a strong light flash that decays.
   - water: white spray column + mist, no fireball.
   - outOfBounds: nothing.
7. **Particle system**: fixed-capacity pool per layer, struct-of-arrays, CPU-simulated
   (pure, tested), drawn as one instanced, camera-facing sprite mesh per layer:
   - *smoke layer*: normal alpha blending, sorted shaded billows from a procedural density tile.
   - *fire layer*: additive blending.
   When the pool is full the oldest particle is replaced. Puffs fade out near the camera so trail puffs
   passing the chase camera never fill the screen.
   Changing settings during an impact must keep live particles visible, including while paused. Reuse the layers if
   their budget is unchanged. On resize, keep the youngest live particles that fit each layer, preserving their age,
   motion and appearance. Populate the replacement meshes immediately without advancing playback.
8. **Reset**: a new run clears all particles and lights.
9. Effects never affect the simulation (render only). They pause with the game.
10. **Crash screen delay**. Distance Run uses the visible 3.4 s playback clock in [game composition](game-composition.md).
    Emit ground fire and smoke or water spray once, even when Structure disabled the controls.
    Preserve the final view behind the summary until the player chooses another action.
11. **Pad dust** (Medium and up). The initial blast also lifts a second ring of ochre grit, spread evenly
    in angle with seeded jitter. It rolls outward close to the surface and dissipates before the smoke.
    Reuse the smoke pool and leave its capacity unchanged. Low keeps the initial blast alone.
12. **Heat shimmer** (High and Ultra effects). Refract the scene colour in the existing presentation pass,
    before combining with bloom. Project a soft, depth-tested disc behind the nozzle, scale it with distance
    and throttle, and ripple the sampling coordinates with time. Keep HUD text unaffected. Suppress when the
    engine is off, after reset or behind the camera. Zero elapsed time freezes the ripple.

### 2.13 Distance Run ground impact

At warhead level 16 and above, show a raised, translucent white pressure front expanding ahead of dust. Follow the fitted terrain grid with a bright crest and soft trailing edge. Allow one reusable ring draw on every tier, with no additional terrain queries, simulation or audio events. Pause, expire and reset with the impact. Exclude water, midair and out-of-bounds events.

Use one primary event at the interpolated contact point. The two provided video references inform the
sequence. Take the low outward sweep and rising dark smoke from the first impact in the aerial
view. Bring the second clip's irregular white-hot and orange fireball down to the ground. Keep the
game's existing viewer position, timing and [synthesized sound](run-audio.md). Use original
procedural graphics, without embedding footage, scene geometry, text or music.

At the first visible frame show a hot centre and a brief local light on supported tiers. Expand
uneven fiery lobes, reveal cooler orange pockets and let them roll into shadowed smoke. A pale
dust front sweeps out close to the terrain while small flecks rise and fall. Keep the billows
in world space, shaded with animated noise and sorted back to front. Keep one in six
clouds lower to connect the column to the impact. Limit the projected half-height of each
dust puff to its clearance above the surface. Preserve its width and let it appear round
when seen from above. Use a 0.04-unit margin, soften the bottom edge of rising smoke
and vary the density of the dust sectors. Cap this extra layer at
one instanced draw and hide it during flight. Keep a visible cloud at the end of the 3.4 s
playback. Hold the frame through pause, quality switches and results. Clear everything on retry.
Leave the existing splash and midair bursts distinct. No scenery or vehicle edits.

### 2.14 Ground impact detail and course props

Open each flare with a broad hot centre, especially at buildings. Give the first flare
at least a 4-unit diameter on one lobe, or 6 on a building. Let the lobes peel away at different
times and roll outward as they rise. Use a bright interior, a cooling rim, occluded
smoke and short ember streaks. Orient each streak along its projected path. Break up
the dust ring with low swirls. On elevated contacts, start fire and flecks at the
contact and keep the dust on the ground at the site's elevation.

For [course scenery](course-art.md), add a separate delayed pulse with its own
origin, flash, smoke and embers. Anchor moving objects at the actual contact.
On a sloping road use the ground at the parked truck contact for the dust floor.
Share `courseBurstFor(model).delay` with the scenery renderer to coordinate prop removal.
Return a single `true` from `RocketEffects.update` on the frame the second pulse
starts so [game audio](run-audio.md) can play its cue. This also applies on Low.
Discard fully transparent fragments before writing any post-processing attachments.
An overhead view of fading dust must have soft edges without rectangular marks on
the terrain, including when ambient occlusion is enabled.
Let the first fireball cool and thin out as the second opens so its smoke cannot
hide the second flare from the chase camera. Keep the full smoke column on misses.
The tank gets a tall second fireball with dark smoke. Trucks have a shorter,
more compact flare, parked aircraft a broader one. The dish gets a quick hot
shower. Vary the timing and spread for the two other static installations.
For the hangar and barracks, use a lower, dust-heavy secondary burst that exposes
the separately animated rubble by the time results appear.

Use the shared visible effects clock, including pause, retry and settings changes.
Keep one sorted draw for all impact sprites. Reuse the existing light for both
flashes, keeping it off on Low. A normal ground miss triggers only the first event.
No changes to gameplay, dependencies or remote calls.

Reviewed the [three.quarks batch renderer](https://github.com/Alchemist0823/three.quarks)
and [ShaderParticleEngine](https://github.com/squarefeet/ShaderParticleEngine).
The existing WebGPU and WebGL2 layer already batches transparent sprites and shares
a noise tile. Extending that layer keeps both events in one depth order and uses
the game's existing pause and resource lifecycle.

### 2.15 Highland daylight pass

Preserve the gameplay events, pause clock and existing propulsion modes. Use a warm axial
glow at the live nozzle with a small bright centre that still reads in the rear view. Its
short flare recedes into a faint amber wake as the pad dust spreads. Do not depend on bloom
for visibility. Use one non-shadowing event light for launch, low-intensity cruise spill and
both impact pulses. The separate existing engine light still handles booster operation.
Low disables the event light and the second noise sample. All light contributions end
when their cue ends. A water or bounds event immediately cancels launch lighting.

Emit at exact fractional distance or time crossings, including the remaining fraction of the
frame in each new puff's age. Stop at the end of the burn. Continue advancing old, world-space
puffs toward the vegetation wind. Keep a stable texture phase per particle through depth
sorting, expiry of neighbours and tier changes. Stretch young puffs along their projected
emission path. Fade large sprites near the eye and soften the bottom of dust against the pad.
Share the seeded density tile with the impact shader. Keep the near-camera haze thin enough
to see through on chase views, including at low speed.

On land, retain staggered cooling and prop-specific timing. Restrict the brightest parts to
small broken pockets of the first flash. Sweep dust out along the surface, throw a mix of
cool earthen chips and hot streaks, and darken the underlying ground with a mottled,
terrain-fitted patch. Ground samples are read only when contact starts. Hold the patch
through results and pause, clearing it on retry. Water has a fading foam ring and mist
without scorch or sparks. Bounds and airborne crossings have no surface treatment.
Ignore duplicate launch and terminal notifications until reset. A stale
burning pose after contact cannot restart emission. All graphics stay cosmetic.

### 2.16 Animated plume artwork

Bake four sets of 64 frames into a single local 16 × 16 sheet. Each cell stores the
integrated opacity, shaded daylight and internal fire visibility of an original
animated volume. Interpolate adjacent frames without wrapping into another clip.
Pick the clip, playback rate, orientation and starting phase from each billow’s
stable seed. On pause and settings changes, sample the same frames. Make the
outer folds darken before the interior and let light through thinning smoke.
Break up the dust layer with the same shaded volume data. Preserve the pause
clock, ground and prop cues, water and airborne events and world-space ordering.
Use irregular curling filaments around the flame and groups of fine glowing grains.
On Medium and higher, each existing ground streak releases up to seven smaller
companions. Reuse the same instanced draw and clear them on retry. Let a few
grains drift as the outer wisps break up. Dissipate foreground trail particles
more quickly after ground contact, keeping splash and flight presentation unchanged.
Fetch and decode the sheet in the background at low priority. Startup never waits for
the effects `ready` promise. Keep a valid 1 × 1 texture bound until the sheet is ready.
An impact that starts before decode completes uses procedural smoke for its full
duration, including pauses. Only the next impact can switch to the baked sheet.
Resolve `ready` on successful decode or failure so tests can wait for a stable choice.

## 3. Parameters (`src/config/effects.ts`)
| Name | Value | Unit | Notes |
|---|---|---|---|
| flame.coreLengthM / plumeLengthM | 1.2 / 4.2 | m | at full throttle |
| flame.coreRadiusM / plumeRadiusM | 0.12 / 0.26 | m | |
| flame.minThrottleScale | 0.25 | — | length at idle throttle |
| flame.flickerAmount | 0.12 | — | ± length fraction |
| flame.hdrIntensity | 10 | — | emissive multiplier |
| fireIntensity | 3.2 | — | emissive multiplier for fire particles |
| light.intensity / distanceM | 60 / 40 | cd / m | engine light |
| light.flashIntensity / flashDecayS / radius | 680 / 0.14 / 18 | cd / s / m | Airborne peak |
| ignition peak / decay / radius | 225 / 0.095 / 12 | cd / s / m | pad flash |
| afterglow length / width / onset decay | 2.55 / 0.86 / 0.74 | m / m / s | axial glow at full ignition |
| cruise spill intensity / radius | 7 / 4 | cd / m | follows hot wake, off on Low |
| bloom.strength / radius / threshold | 0.46 / 0.36 / 0 | — | emissive buffer only |
| ambientOcclusion radiusM / thicknessM / distanceExponent / samples / resolutionScale / strength | 2.5 / 2 / 1.4 / 9 (Ultra 12) / 0.5 / 0.85 | m, — | GTAO + denoise |
| trail.spacingM | 1.6 | m | one puff per this distance |
| trail.minRatePerS | 30 | 1/s | |
| trail.lifeS | 4.5 | s | |
| trail.startColor / endColor | 1.21,1.18,1.12 → 0.96,0.99,1.02 | linear RGB | |
| trail.startAlpha / cruise fraction | 0.76 / 0.74 | — | × throttle |
| trail.startSizeM / endSizeM / cruise fraction | 1.14 / 7.8 / 0.86 | m / m / — | |
| trail rise time / initial stretch | 0.044 / 4.4 | s / m | fades into the expanding cloud |
| trail dispersal jitter / drag response | ±0.60 / 1.35 | m/s / per s | independent per axis, extension decays exponentially |
| camera fade | 1.8 → 6.2 + 0.8 × diameter | m | fully transparent at the inner distance |
| trail.buoyancyMps2 | 0.6 | m/s² | |
| trail.dragPerS | 1.2 | 1/s | |
| trail.windMps | 1.65 × vegetation direction | m/s | also drives the impact cloud |
| blast.puffs / speedMps / lifeS | 60 / 14 / 3.2 | | |
| blast fire count / life / smoke diameter | 12 / 0.32 / 1.1–5.4 | puffs / s / m | staggered radial sectors |
| pad dust count Low / Medium / High / Ultra | 0 / 24 / 40 / 40 | puffs | |
| dust ring radius / lift | 1.5–3 / 0.18 | m | angular jitter ±0.4 of a sector |
| dust velocity radial / upward | 8–13 / 0.1–0.6 | m/s | drag 1.1/s, no buoyancy |
| dust life / diameter / opacity | 1.1–1.8 / 0.45→2.6 / 0.55 | s, m, fraction | RGB (0.48,0.31,0.15) → (0.72,0.61,0.46) |
| shimmer centre offset / radius | 3.8 / 1.35 | m | × flame scale, cruise ×0.55, radius capped at 12% of screen height |
| shimmer ripple | 2.5 | pixels | peak at full power, 12 and 17 rad/s, 23 and 17 rad per disc radius |
| Distance ground lobe / dust / fleck count | 24 / 32 / 40 | sprites | One reusable layer |
| Combined impact cap | 96 Low, 144 other tiers | sprites | Low redistributes the original 96 between both events |
| Prop delay | 0.15–0.34 | effect s | Radar 0.15, barracks 0.17, hangar 0.18, system 0.21, truck 0.23, aircraft A/B 0.25/0.27, tank 0.30, battery 0.34 |
| First cloud fade on prop contact | 0.14 | effect s | Centred on the second flare |
| Distance ground flash | 570 / 0.13 | intensity / s | Peak and exponential decay, off on Low |
| terrain patch | 4.8 / 16 / 0.29 | m / subdivisions / m | radius, grid resolution, surface lift |
| splash ring | 1.8 | s | soft white foam |
| Distance ground heat | 0.66–1.15 | effect s | Stagger cooling, then keep smoke through results |
| Distance ground dust spread | 5.2–10 | scene units | Staggered sectors around contact |
| Ground grains on Low / Medium / High / Ultra | 0 / 80 / 176 / 288 | instances | Eight per group, some drifting through the smoke |
| Ground atlas | 3584² | texels | 256 frames of 224² |
| Distance ground noise | 128² | texels | Seeded tile with relief, shared by all sprites |
| explosion.firePuffs / smokePuffs | 50 / 70 | | |
| explosion.fireLifeS / smokeLifeS | 0.9 / 7 | s | |
| splash.puffs / lifeS | 70 / 2.5 | | |
| budget (total particles) | low 300 · medium 900 · high 1800 · ultra 3200 | | |
| tier features | low: no bloom, no light, no shock diamonds | | |

## 4. Interfaces
- `createRocketEffects(scene, tier, cfg?, groundHeightAt?)` → `{ ready, heat, impactSeed, update(state, dtS, eye?), launched(pose), crashed(cause, at, hit?, levels?, nuclear?, impact?), reset(), setTier(tier), dispose() }`
  - Pass the original cause including shockwave
    and the optional course hit. Update with the camera eye for sorting.
  - `state`: nozzle world position, exhaust direction, missile velocity, throttle, engineOn.
- `createScenePresenter(renderer, scene, camera, { tier, heat, bloom, ambientOcclusion })` → `{ render(), setOptions(o), dispose() }`. The presenter samples the scene at displaced UVs only where the depth is behind the heat centre. Set `heat` from `fx.heat` at startup and after changing tiers.
- `MissileView.exhaust(outPos, outDir)` and `MissileView.setEffectsTier(tier)`; `MissileVisualState.timeS` drives flicker.
- Pure: `createParticlePool(capacity, previous?)`, `spawnParticle`, `stepParticles(pool, dt, env)`, `trailSpawnCount`, `blastParticles(rng, …)`, `explosionParticles(rng, cause, …)`, `flameLength(throttle, cfg)`.

## 5. Rendering / Assets
Sprites use `SpriteNodeMaterial` with instanced attributes.
One shared, generated 128² scalar density tile drives the launch, smoke, flare and terrain response.

Run `node assets-src/textures/impact/bake.mjs` from the repository root with Node 22+
to regenerate `public/assets/textures/impact/plumes.png`. The script uses four workers
to render animated noise volumes, each 96 slices deep. Red stores coverage. Green and
blue store directional scattering and internal glow, both weighted by coverage.
Generate the 3584² runtime WebP from that PNG with Pillow 11.3.0 offline.

```sh
python -c "from PIL import Image; p='public/assets/textures/impact/plumes'; Image.open(p+'.png').save(p+'.webp', quality=95, method=4)"
```

Sample the sheet as linear data and blend neighbouring frames before recovering
the two light channels. The sprites follow world-space trajectories. Directional
shading is baked into the frames, so it cannot track a moving sun.

## 6. Out of scope (this step)
Sound, physical debris, changes to terrain data, wind from settings.

## 7. Acceptance criteria
- [x] Check the clip range and seeded playback through 2.5 s, including pause and Low.
- [x] Inspect the opening flash, rolling flames, ash and late dissipation in the running game.
- [x] Check that the fine grains pause, respect tier limits and clear on retry.
- [x] Check the fallback, outer wisp dispersion and post-contact trail fade.
- [x] Launch and impact events are idempotent until reset. Late pose updates cannot restart a trail.
- [x] The light is spatially bounded, disabled on Low and ends immediately for a splash or bounds event.
- [x] Equivalent 30 and 144 Hz paths give equivalent positions and ages, including a stopped trail.
- [x] Ground darkening conforms to a sloped surface, survives pause and clears on reset. Water has foam only.
- [x] Confirm rear glow, launch dust, trailing smoke, flame colour and aftermath in the running game.
- [x] Verify varied stagger, streak direction, contact height, model-specific responses,
      visibility through the first cloud, bounded combined draws, pause, tier changes, retry and disposal.
- [x] A ground miss gives one flash, outward dust and staggered cooling, followed by a lingering, shaded smoke cloud.
- [x] Verify sorting, pause, quality changes, reset and isolation from water and airborne effects.
- [x] Paused impacts survive settings changes, including a switch to Low and back. Smaller pools drop older particles first.
- [x] Tier changes update grit and shimmer, reset clears shimmer, and projection shrinks with distance (`heat-shimmer.test.ts`).
- [x] Pool: spawn, age, expire, overwrite-oldest when full, reset (tests)
- [x] Trail spawn count continuous across frame rates and speeds (tests)
- [x] Bursts: deterministic for a seed, correct counts, water → no fire (tests)
- [x] Flame length follows throttle, zero when engine off (tests)
- [x] Visible in browser: flame + glow, nozzle fire, smoke trail, launch blast, ground explosion (water splash covered by tests only)
- [ ] Low tier: no bloom / no light, still works; WebGL2 (`?webgl=1`) works
- [ ] Frame rate not visibly hurt on medium — not measurable yet: the whole game ran at ~1.5 fps during parallel environment work, with or without effects (2026-12-11)

## Verification of Distance Run impacts

With the atlas request held open, Chrome rendered the procedural fallback on both
WebGPU and WebGL2. Releasing the request left the paused frame pixel-identical.
The next impact used the baked texture. Compared with the PNG at 0.32 s in the
same 480 × 320 scene, the WebP differed by less than 0.4 levels out of 255 on
average in each channel. The transfer fell from 14,506,557 to 2,419,718 bytes.

The 2026-12-15 studio pass covered four visual iterations. The first showed
flat dust ovals. The second improved contrast but left rigid spokes of smoke.
The third shortened the spokes, dispersed the foreground trail and kept a few
embers aloft. The fourth reduced the opacity and the lit radius of dust.
High WebGPU and Low WebGL2 both completed a 1280×720 run at 73 m with two rings,
$15 and a clean retry. Seven sampled frames spanned the 2.5-second impact.

The eight course impact tests check both flare peaks, transparency, sound timing, raised contacts, the ten sites,
moving vehicles, streak direction, pausing, quality changes, cleanup and splash isolation.
WebGPU preview exposed early prop removal while the first flash was still small.
Both flares now start with a broader hot centre, with a larger diameter at buildings.
The production preview showed faint square edges around dust from overhead. Discarding
fragments at or below 1/255 opacity before writing the scene attachments removed the
rectangles in the High WebGPU and Low WebGL2 comparisons.

On 2026-12-12 the starter career hit land at 73 m and paid $7. The first browser pass showed
flat cuts at the foot of the dust sprites. After limiting projected height, the second pass showed
a low, irregular rim and continuous rising smoke through results. A repeat run paid once again.
The same production preview showed the impact from a higher-speed run at 40,991 m.
The separate Ground Impact suite checks sorting, fading, eye height, pause, resets and event isolation.

## Campaign impact

Pass the flight's immutable levels to `crashed`. Default to both zero. Keep the existing
primary effect at 1× strength. On ground contact scale billow diameter, spread, lift,
light range and the fitted surface response by Warhead power plus 0.12 per Radius level.
Scale flash intensity by the square of this factor. Retain particle counts and timers.
Allow a reaction radius of at least 10 m times Warhead power or the Radius unlock,
whichever is greater. Stretch the fitted brown earth mark to at least half of that radius
when Radius is purchased. Keep slope samples and dust coordinates in world units.
Headquarters uses a second pulse at 0.20 s, spread 2.4, rise 0.9, heat 0.85
and masonry fade. See [scenery](civilian-scenery.md) for transient instance changes.
Fit the mark above raised pavement and expose dark fissures in the earth around
the centre. Keep dust samples relative to the actual ground. Pass the original
contact elevation to scenery so a roof strike can damage the upper floors.
Water, airborne effects and out-of-bounds play are unchanged.

- [x] Check default scale, upgraded spread, flash, scar and reset.
- [x] Verify ground-only damage, instance restoration, textures and disposal.

## Changelog

- 2026-12-19 — Linked CityHQ blackout and floor release to the same contact in live play and replay. Verified direct and nearby hits.

- 2026-12-19 — Reused the airborne burst for [base interceptions](base-defence.md) in live play and replay.

- Extended the front to 2.1 seconds of uninterrupted movement and added a threefold equipped footprint. The front and masonry share travel timing in src/sim/world/building-damage.ts.

- 2026-12-18 — Preserved roof strike altitude and raised the fitted mark above village lanes. Added fissures using the existing noise samples. Verified slope fitting, pause and reset.

- 2026-12-18 — Specified raised pavement scoring and elevated scenery contact.

- 2026-12-18 — Scaled the light, billows and fitted brown earth response. Verified upgrade scaling, reset and the dedicated Headquarters pulse.

- 2026-12-18 — Specified campaign scaling, scorch and transient scenery response.

- 2026-12-15 — Load the full-resolution WebP in the background and keep procedural smoke for impacts that begin before decode.

- 2026-12-15 — Implemented §2.16. Verified the in-game effect on both backends and ran 69 effects tests.

- 2026-12-15 — Specified §2.16 for the Distance Run ground plume.

- 2026-12-15 — Implemented §2.15. The first 1280×720 High WebGPU pass showed distinct rear glow, ignition dust, trail and impact lobes. Extended the young smoke filaments to smooth gaps in the chase view, warmed the cooling lobes and softened the silhouette of earthen chips.
- 2026-12-15 — Specified visible rear exhaust, frame-independent smoke, finite lighting and surface interactions after inspecting the launch and landing sequence.

- 2026-12-13 — Checked that the dust floor follows the terrain under moving scenery.
- 2026-12-13 — Verified the tank's two bursts on Island 01, then checked transparent
  edges with each backend using the same isolated scene.
- 2026-12-13 — Synchronized the second sound with the flash even on Low with lighting disabled.
- 2026-12-13 — Added rolling lobes, projected ember streaks and a delayed, prop-specific
  flare in the existing impact draw. Exposed shared timing for the scenery renderer.
  All 54 effects tests passed including five new course impact tests.
- 2026-12-13 — Specified an irregular rolling ground burst and a delayed pulse for each course prop.
- 2026-12-12 — Implemented one shaded burst with the cloud tile, sorting and the corrected dust front.
  Six tests passed. Rechecked the contact edge and smoke through results in the production preview.
- 2026-12-12 — Specified softer terrain contact after the first playback showed flat cuts across the dust front.
- 2026-12-12 — Specified a distinct ground burst in Distance Run using both video references.
- 2026-12-12 — Preserved live particles across settings changes. Tests cover bloom changes, High → Low → Ultra while paused, and particle age, motion and replacement order after resizing.
- 2026-12-12 — Specified the longer Distance Run impact sequence.
- 2026-12-12 — WebGPU preview entered flight with effects enabled. The static benchmark excludes active exhaust.
- 2026-12-12 — implemented preset-gated dust and local heat shimmer. Tests cover seeded dust, tier changes, projection, pause, engine-off and reset.
- 2026-12-12 — specified local refraction and a second dust ring with per-tier budgets.
- 2026-12-12 — cap non-Ultra GTAO at 9 samples, retaining half-resolution denoise.
- 2026-12-11 — draft
- 2026-12-11 — implemented: particle pool + emitters (tested), instanced sprite layers, two-layer HDR flame with shock diamonds and engine light, emissive-only bloom, launch blast, explosion/splash, crash-screen delay, near-camera fade
- 2026-12-12 — presenter: GTAO ambient occlusion (+ denoise) behind the `ambientOcclusion` graphics option; `setBloom` → `setOptions({ bloom, ambientOcclusion })`

## Ground debris contact

Owner files: `src/render/effects/impact-detail.ts`, `impact-detail.test.ts`, `surface-response.ts`. Give heavy debris one short rebound and a settling phase on the fitted ground patch. Use the cached local height and slope at each position. Keep pieces clear of street surfacing. Apply reduced lateral travel after contact, leave faint dark fragments visible through the final shot and restore the batch for retry. Use the existing spark draw and count limits. A distant rooftop burst can fall freely without snapping down to ground level. Keep low quality and water effects unchanged.

- Specified debris rebound, slope contact, bounded settling and no additional ground queries.

- 2026-12-18 — Verified one heavy particle per four streak groups, a damped bounce on the fitted slope and settling without additional terrain queries. Heavy chips use 37% of the generated lift, a 0.32 rebound fraction and a 1.83 s lifetime. Low keeps its zero-particle budget.

## Directional impact pass

Owner files include `src/render/effects/{rocket-effects,impact-billows,ground-impact,impact-detail}.ts` and `src/config/effects.ts`. Retain the particle, texture and draw budgets. Cache the last incoming direction from flight. Bias glowing streaks, ash and fragments forward on glancing hits. Preserve radial spread on vertical hits. Use turbulent, tapering folds and faster cooling on the rim. Keep the flash at the contact point while dust and debris share the terrain reference even for a roof without an objective. Let the remaining smoke fade over the 3.4 s camera hold at 0.9 playback speed. Check placement, pause and seeded animation using short focused checks.

- Planned directional breakup and roof clearance.
- Implemented incoming-direction bias, tapering wisps and a shared floor offset. Smoke and chips now fade by 3.04 effect seconds. The focused ground, course and fragment checks passed.

## Ground impact scale and colour — implemented

Scale the complete visual footprint from the game radius and warhead strength. Show a short, deep red outer flash with a brighter centre. Expand in the first half second, lift a turbulent smoke crown over a trailing column, let cooler dust run outward at ground level and keep the upper cloud readable until the workshop cut. Neither vehicle bursts nor building dust may erase that column. Keep the current instanced draw budget. Frame the height and spread together, preserving approach direction. Sound, weather, terrain and the damage rules stay separate.

The [NASA Wallops Antares sequence](https://svs.gsfc.nasa.gov/10147) provides an exterior reference for the fireball and rising plume. [SideFX Pyro](https://www.sidefx.com/docs/houdini/news/21/pyro.html) describes the separate ground surge and rising smoke trails. Red is an artistic choice. Distances and times are for the game.

Owner files — src/config/effects.ts, src/render/effects/{ground-impact,impact-billows,impact-detail,rocket-effects,impact-scale.test}.ts, src/render/camera/distance-camera.ts, src/game/app.ts.

### Changelog

- 2026-12-18 — Scale the full ground effect using `power + (radius / 11) × (0.9 + 0.1 × power)`. At maximum upgrades the Sejjil visual multiplier rose from 2.28 to 13.36 and Sarmat from 2.60 to 26. The scar separately covers the footprint. Keep the existing particle budget. The light and fire shift from red to amber, dust spreads along the ground and the smoke crown outlasts the ground dust through the cut at about 3.06 effect seconds. Preserve this first flash when a secondary burst starts.

### Impact centre — implemented

Owner files — `src/render/effects/{impact-billows,rocket-effects,impact-scale.test}.ts`. Anchor the primary hot core and initial light to the contact X/Z across all upgrades. Keep the strongest early cloud centred even on glancing hits. Dust expands around contact while fine debris and later smoke retain their directional motion. Secondary bursts belong to struck props and must not shift the primary footprint. Use a separate activation for the ground camera described in camera.md.

- 2026-12-18 — Anchored the hot core and first light to contact. Kept the target burst separate and checked an impact over Kilbrae in Chrome.

- 2026-12-18 — Implemented denser white boost and cruise smoke and the level 16 ground shockwave. Verified particle count, density, threshold, pause, expiry, and reset in trail.test.ts and rocket-effects.test.ts. Owners include src/render/effects/ground-shockwave.ts and src/config/effects.ts.

### Large impact smoke

Scale the optical density of cooling, airborne primary billows with the size of the burst. Preserve a dark core under the red flash, a light ash-white crown, and visibly shaded folds as the column rises. Keep the outer dust sweep, sparks and secondary collapses independent. Use existing samples and instances. Owners — `src/render/effects/ground-impact.ts`, `src/render/effects/ground-impact.test.ts`.

- 2026-12-18 — Verified the scaled impact cloud in Chrome during ignition, ascent and dispersal. The ground wave and amber mission zone remain independent.

## Impact update

Triple reach and visual scale with the nuclear upgrade. Continue the white crest beyond the impact framing, fading as it moves.

Show a separate airborne burst on interception using the particle budget of an ordinary impact. Keep the smoke and flash at the collision and leave the ground intact. Additional owners include `src/render/effects/emitters{,.test}.ts`.

Changelog — Added the continuing white front, upgraded radius and larger aerial burst.

## Impact replay

Owners — `src/render/effects/rocket-effects.ts` and `src/render/effects/rocket-effects.test.ts`.

Pass `{ velocity }` at live contact and record the returned effects object's `impactSeed` after the call. After `reset()`, replay the same contact with `{ velocity, seed }`. Use the original terminal velocity. The effects copy and normalize it. A separate random stream keeps each burst independent of trail emission and replay count. Sample at zero for the first frame, then advance by elapsed effect time. A zero delta holds the current frame.

Replay extends the original chip and spark trajectories with more fragments from the same instanced buffer. Low uses up to 80 fragments, Medium 176, and High and Ultra 288. Reuse the next preset's billow detail up to Ultra. Damage rules and live effects budgets stay unchanged. Re-sort the billows when the paused replay camera changes.

### Changelog

- Added seeded impact playback and denser replay debris. Tests cover the first frame, pause, small steps, a one-second seek, replay seed reuse, debris positions and quality changes.
