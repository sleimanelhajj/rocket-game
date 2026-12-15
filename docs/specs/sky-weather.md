# Sky, daylight and weather

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Atmosphere](atmosphere.md), [Environment](island-environment.md), [Graphics](graphics-settings.md) |
| Owner files | `src/config/sky-weather.ts`, `src/render/environment/{sky-weather,sky-weather.test,weather-effects,island-environment,lighting,atmosphere,wind,vegetation-models}.ts`, `src/game/app.ts`, `src/ui/hud/flight-options.tsx` |

## Behaviour

Both game modes share one presentation clock. Changing weather, graphics quality, world or time of day leaves physics, terrain, progression, visibility of HUD markers and the clock untouched. Advance by active presentation seconds only. A paused clock still responds immediately to manual selections.

- **Time of day** offers Auto, Morning, Day and Golden hour. Auto traces an eight-minute daylight loop. Day preserves the original clear-sky direction and energy. Golden hour uses the original `sunset` save key.
- **Weather** offers Auto, Clear, Partly cloudy, Overcast, Valley mist, Drizzle, Heavy rain and After rain. Overcast and Heavy rain retain the `cloudy` and `rain` save keys. Auto starts partly cloudy, clears, clouds over, rains and recovers in three minutes. The ground stays wet after a shower. After rain holds a sunlit, wet scene without precipitation.
- **Transitions** blend for 1.65 seconds during play, starting from the current appearance even if interrupted. Startup and paused previews apply immediately. Cloud cover reduces direct sunlight, increases diffuse fill and broadens the shadow filter. Reflected light from damp ground is cooler.
- **Clouds** combine the [Three.js SkyMesh](https://threejs.org/docs/pages/SkyMesh.html) low deck with a drifting upper layer. A 128×128 single-channel texture supplies density, fine wisps and a sample towards the sun for edge lighting. Both layers share one sky draw and respect Clouds off.
- **Rain** uses one depth-tested batch of short windblown streaks near the viewer. Use 128, 464, 896 or 1344 streaks on Low, Medium, High or Ultra respectively. Reuse the position buffer while paused. Fade rain between 1,200 m and 1,800 m above sea level. Stop drawing when dry or above that band. Low retains a small sample of near-camera drops. Fog off remains off.

### Highland light and horizon

The 28° daylight sun at 128° azimuth is the reference for a 256×128 linear equirectangular
sky and ground probe in `sky-probe.ts`. Three filters this once for standard and physical
materials. Rotate its broad warm sky lobe with azimuth, dim it at dusk and in storms, and
keep the directional light responsible for the sharp sun. Use a 0.82 hemisphere multiplier
for residual diffuse fill. Defer the probe until the view distance is Medium or longer.
Near skips the filtered environment lookup and uses 1.8× the normal hemisphere light.
Share the probe across quality and island changes, restore the previous scene environment
on Near and teardown and test its lifetime and sky/ground contrast.

Composite the sky into the current horizon tint at the waterline. Keep the solar disc bright
while bringing the rest of the sky into the terrain exposure. Draw two low-contrast distant
ridge profiles from one wraparound 1,024-texel lookup in the sky pass on Medium and longer
views. Restrict side lighting to the top 0.025–0.05 radians of each crest so the distant
valleys avoid vertical bands. These purely scenic peaks retreat with altitude and cloud cover. No collision,
additional render target or shadow casting. Test profile determinism, wrap and lifetime
in `highland-sky.test.ts`. Owners include `src/render/environment/{sky-probe,highland-sky}.ts`.

## API and verification

Call `env.updateSky(timeOfDay, weather, deltaSeconds)` before `env.update(focus, camera)`. It returns sun angles in degrees and normalized `daylight`, `cloud`, `rain`, `wetness`, `mist` and `wind`. Use `rain` for active precipitation and `wetness` for lingering surface water. `rainAtHeight(rain, altitudeM)` applies the same falloff for sound and visuals. Both selectors default to Auto.

Automated checks cover the saved choices, rain onset and recovery, interrupted transitions, pause, altitude limits, camera motion, cloud texture generation, buffer reuse, quality changes, matching sun and shadow coverage, and effect teardown. Compare Day with Clear weather against Golden hour with Heavy rain. Select Clouds off to check both layers disappear, then return to Auto. The built-in low deck retains the renderer’s wind animation even while the daylight and weather cycle is paused.

## Changelog
- 2026-12-15 — Implemented the skyline, probe and Near fallback. Checked the daytime WebGPU and rainy WebGL2 views. The horizon is a scenic sky layer with altitude falloff and no horizontal parallax.
- 2026-12-15 — Added the Near fallback to skip probe generation and filtering on Low.
- 2026-12-15 — Specified a reusable sky reflection probe and layered highland horizon.
- 2026-12-13 — Checked sunset and rain on the course and clear morning in the menu preview.

- 2026-12-13 — implemented independent daylight and weather settings, single-pass layered sky, moving sun, changing haze, and tiered local rain. Checked both WebGPU and WebGL2 shader generation and covered live quality changes in tests.

- 2026-12-13 — specified selectable daylight, two cloud layers and camera-local precipitation.
