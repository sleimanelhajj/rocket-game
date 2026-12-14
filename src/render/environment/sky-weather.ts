import { Color, SRGBColorSpace } from 'three/webgpu';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ATMOSPHERE_CONFIG } from '@/config/atmosphere';
import { cloudLookFor } from '@/config/clouds';
import type { EnvironmentConfig } from '@/config/environment';
import type { GraphicsQualitySettings } from '@/config/graphics';
import { skyAt, type TimeOfDay, type Weather } from '@/config/sky-weather';
import type { AtmosphereFog } from './atmosphere';
import { sunColorForElevation } from './atmosphere-math';
import type { EnvironmentLighting } from './lighting';
import { sunDirection } from './sun-direction';
import { addHighClouds, createRain } from './weather-effects';

const sunset = new Color(0xffb692);
const overcast = new Color(0x8ba1b6);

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
  let layer: ReturnType<typeof addHighClouds> | undefined;
  let dome: SkyMesh | null = null;
  let look = cloudLookFor(false);

  function apply(graphics: GraphicsQualitySettings) {
    const { cloud, daylight, rain: wet, elevationDeg, azimuthDeg } = state;
    const { sun, sunDir, hemi } = lights;
    const direction = sunDirection(elevationDeg, azimuthDeg);
    sunDir.set(direction.x, direction.y, direction.z);
    const storm = cloud * cloud;
    const strength = 1 - 0.87 * storm;
    sun.color.setRGB(...sunColorForElevation(elevationDeg, ATMOSPHERE_CONFIG), SRGBColorSpace);
    sun.intensity = config.lighting.sunIntensity * (0.55 + 0.45 * daylight) * strength;
    hemi.color
      .setHex(0xcbe2ff)
      .lerp(sunset, (1 - daylight) * 0.43)
      .lerp(overcast, 0.35 * storm);
    hemi.groundColor.setHex(0xb1a283).lerp(overcast, 0.38 * storm);
    const fill = graphics.viewDistance === 'near' ? 1.8 : 1;
    hemi.intensity = config.lighting.hemiIntensity * fill * (0.65 + 0.35 * daylight + 0.5 * storm);
    horizon
      .setHex(ATMOSPHERE_CONFIG.hazeColor)
      .lerp(sunset, (1 - daylight) * 0.84)
      .lerp(overcast, storm);
    haze.setLight(horizon, sun.color, strength);
    haze.setDensityScale(
      ATMOSPHERE_CONFIG.densityScale[graphics.viewDistance] * (1 + 0.35 * storm + 1.7 * wet),
    );

    if (!dome || !layer) return;
    dome.sunPosition.value.copy(sunDir);
    dome.turbidity.value = config.sky.turbidity + 5 * storm;
    dome.showSunDisc.value = 1 - wet;
    dome.cloudCoverage.value = Math.min(1, look.coverage * 2 * cloud);
    dome.cloudDensity.value = look.density * (0.7 + 1.2 * storm);
    layer.drift.value = seconds * 0.017;
    layer.storm.value = 0.69 * storm;
    layer.ridges.value = graphics.viewDistance === 'near' ? 0 : 1 - 0.82 * storm;
    layer.tint.value.set(0.87, 0.51 + 0.38 * daylight, 0.37 + 0.61 * daylight);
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
      seconds += Math.max(0, delta);
      state = skyAt(time, weather, seconds, config.lighting);
      apply(graphics);
      return state;
    },
  };
}
