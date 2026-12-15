import { Color } from 'three/webgpu';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ATMOSPHERE_CONFIG } from '@/config/atmosphere';
import { cloudLookFor } from '@/config/clouds';
import type { EnvironmentConfig } from '@/config/environment';
import type { GraphicsQualitySettings } from '@/config/graphics';
import { blendSky, skyAt, type SkyState, type TimeOfDay, type Weather } from '@/config/sky-weather';
import { inverseLerp } from '@/core/math';
import type { AtmosphereFog } from './atmosphere';
import { updateDaylight, type EnvironmentLighting } from './lighting';
import { sunDirection } from './sun-direction';
import { addHighClouds, createRain } from './weather-effects';

const sunset = new Color(0xd09270);
const overcast = new Color(0x98a8b4);
const shower = new Color(0x748794);
const vapour = new Color(0xc5d1d1);

/** Owns only the precipitation draw. All sky and lighting resources stay with their existing owners. */
export function createWeather(
  config: EnvironmentConfig,
  lights: EnvironmentLighting,
  haze: AtmosphereFog,
  horizon: Color,
) {
  const rain = createRain();
  let seconds = 0;
  let state = skyAt('auto', 'auto', seconds, config.lighting);
  let timeChoice: TimeOfDay | undefined;
  let weatherChoice: Weather | undefined;
  let transition: { from: SkyState; start: number } | undefined;
  let residualWater = 0;
  let layer: ReturnType<typeof addHighClouds> | undefined;
  let dome: SkyMesh | null = null;
  let look = cloudLookFor(false);

  function apply(graphics: GraphicsQualitySettings) {
    const { cloud, daylight, rain: precipitation, mist, elevationDeg, azimuthDeg } = state;
    const { sun, sunDir } = lights;
    const direction = sunDirection(elevationDeg, azimuthDeg);
    sunDir.set(direction.x, direction.y, direction.z);
    updateDaylight(lights, config, graphics, state, seconds);
    const storm = cloud * cloud;
    const strength = sun.intensity / config.lighting.sunIntensity;
    horizon
      .setHex(ATMOSPHERE_CONFIG.hazeColor)
      .lerp(sunset, (1 - daylight) * 0.9)
      .lerp(overcast, storm)
      .lerp(vapour, mist * 0.67)
      .lerp(shower, precipitation);
    haze.setLight(horizon, sun.color, strength);
    haze.setMist(state.mist, seconds);
    haze.setDensityScale(
      ATMOSPHERE_CONFIG.densityScale[graphics.viewDistance] *
        (1 + 0.41 * storm + 1.6 * precipitation + (graphics.viewDistance === 'near' ? 6 : 1.5) * mist),
    );
    rain.setWind(state.wind);

    if (!dome || !layer) return;
    dome.sunPosition.value.copy(sunDir);
    dome.turbidity.value = config.sky.turbidity + 4 * storm + 3 * mist;
    dome.mieCoefficient.value = config.sky.mieCoefficient * (1 + 0.9 * mist);
    dome.showSunDisc.value = (1 - inverseLerp(0.54, 0.83, cloud)) * (1 - 0.95 * mist);
    dome.cloudCoverage.value = Math.min(1, look.coverage * 2 * cloud);
    dome.cloudDensity.value = look.density * (0.37 + 0.65 * storm);
    layer.drift.value = seconds * 0.009;
    const cover = inverseLerp(0.35, 1, cloud);
    layer.storm.value = cover * cover * (3 - 2 * cover);
    layer.ridges.value = graphics.viewDistance === 'near' ? 0 : (1 - 0.86 * storm) * (1 - 0.75 * mist);
    layer.tint.value.set(1, 0.45 + 0.52 * daylight, 0.24 + 0.74 * daylight);
  }

  return {
    rain,
    get elapsed() {
      return seconds;
    },
    get precipitation() {
      return state.rain;
    },
    attach(sky: SkyMesh | null, graphics: GraphicsQualitySettings) {
      look = cloudLookFor(graphics.clouds, graphics.viewDistance);
      if (sky !== dome) {
        dome = sky;
        layer = sky ? addHighClouds(sky, horizon) : undefined;
      }
      apply(graphics);
    },
    advance(time: TimeOfDay, weather: Weather, delta: number, graphics: GraphicsQualitySettings) {
      const dt = Math.max(0, delta);
      if (time !== timeChoice || weather !== weatherChoice) {
        // Apply saved settings on the first frame. While paused, a changed
        // choice is a preview and needs to take effect without advancing time.
        const animate = dt > 0 && timeChoice !== undefined;
        transition = animate ? { from: state, start: seconds } : undefined;
        if (weather !== weatherChoice) residualWater = animate ? state.wetness : 0;
        timeChoice = time;
        weatherChoice = weather;
      } else if (dt === 0) return state;

      seconds += dt;
      const target = skyAt(time, weather, seconds, config.lighting);
      const next = transition ? blendSky(transition.from, target, seconds - transition.start) : target;
      if (next === target) transition = undefined;
      // Surfaces dry over several seconds after the last drops, faster in daylight.
      residualWater = Math.max(0, residualWater - dt * (0.024 + 0.051 * next.daylight));
      state = residualWater > next.wetness ? { ...next, wetness: residualWater } : next;
      apply(graphics);
      return state;
    },
  };
}
