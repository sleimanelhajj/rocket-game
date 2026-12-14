# Sky, daylight and weather

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Atmosphere](atmosphere.md), [Environment](environment-sandbox.md), [Graphics](graphics-settings.md) |
| Owner files | `src/config/sky-weather.ts`, `src/render/environment/{sky-weather,sky-weather.test,weather-effects,sandbox-environment,lighting,atmosphere,wind,vegetation-models}.ts`, `src/game/app.ts`, `src/ui/hud/flight-options.tsx` |

## Behaviour

Both game modes share one presentation clock. Changing weather, graphics quality, world or time of day leaves physics, terrain, progression, visibility of HUD markers and the clock untouched. Advance by active presentation seconds only. A paused clock still responds immediately to manual selections.

- **Time of day** offers Auto, Morning, Day and Sunset. Auto starts at the existing daylight setting and traces an eight-minute loop with a warm low sun, without going dark. Day preserves the original lighting direction and energy under clear skies. Keep shadow culling, foliage backlight, sky disc and haze glare aligned to the moving sun.
- **Weather** offers Auto, Clear, Cloudy and Rain. Auto starts partly cloudy and gradually clears, clouds over, rains and recovers in three minutes. Manual weather is independent of the selected light. Haze thickens, the sun dims and shadows soften perceptually under cloud cover. Return to clear without accumulating tint.
- **Clouds** use the built-in moving low deck and a second, thinner layer of wind-stretched high cloud drifting independently. Respect Clouds off and retain the cheap background when the physical sky is disabled. No extra sky draw, ray marching or external assets. The existing [Three.js SkyMesh](https://threejs.org/docs/pages/SkyMesh.html) supplies cloud and sun uniforms.
- **Rain** uses one depth-tested batch of short windblown streaks near the viewer on Medium or better effects. Use 320, 560 or 768 streaks on Medium, High or Ultra respectively. Reuse the position buffer while paused. Fade rain between 1,200 m and 1,800 m above sea level. Stop drawing when dry or above that band. Low keeps the light and haze changes. Fog off remains off.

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

Call `env.updateSky(timeOfDay, weather, deltaSeconds)` before `env.update(focus, camera)`. Returns normalized `daylight`, `cloud` and `rain` for the presentation and sound systems. `rainAtHeight(rain, altitudeM)` applies the same falloff for sound and visuals. Defaults are Auto for both.

Automated checks cover periodicity, monotonic rain onset, channel independence, pause, altitude limits, buffer reuse, quality changes, matching sun and shadow coverage, and effect teardown. For manual checks, switch between Day with Clear weather and Sunset with Rain. Check the sky, haze and ground lighting together. Select Clouds off to check both layers disappear, and return to Auto to follow the clock again. Both layers are projected onto the sky. The existing low deck retains the renderer’s wind animation even while the daylight and weather cycle is paused.

## Changelog
- 2026-12-15 — Implemented the skyline, probe and Near fallback. Checked the daytime WebGPU and rainy WebGL2 views. The horizon is a scenic sky layer with altitude falloff and no horizontal parallax.
- 2026-12-15 — Added the Near fallback to skip probe generation and filtering on Low.
- 2026-12-15 — Specified a reusable sky reflection probe and layered highland horizon.
- 2026-12-13 — Checked sunset and rain on the course and clear morning in the sandbox preview.

- 2026-12-13 — implemented independent daylight and weather settings, single-pass layered sky, moving sun, changing haze, and tiered local rain. Checked both WebGPU and WebGL2 shader generation and covered live quality changes in tests.

- 2026-12-13 — specified selectable daylight, two cloud layers and camera-local precipitation.
