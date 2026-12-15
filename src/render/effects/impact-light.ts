import { Color, type DirectionalLight } from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import type { SkyState } from '@/config/sky-weather';

/** Keep scene light in linear RGB. Mutate the same two colours bound to the material. */
export function createImpactLight(sun?: DirectionalLight) {
  const key = new Color(1, 0.95, 0.85);
  const fill = new Color(0.82, 0.9, 1);
  return {
    key,
    fill,
    wind: 0.2,
    dust: 1,
    rain: 0,
    setWeather(sky: SkyState) {
      this.wind = sky.wind;
      this.rain = sky.rain;
      this.dust = 1 - 0.56 * sky.wetness - 0.22 * sky.rain;
      const dusk = 1 - sky.daylight;
      const overcast = sky.cloud * sky.cloud;
      const diffuse = 0.82 - 0.31 * dusk + 0.22 * overcast + 0.14 * sky.mist;
      fill.setRGB(diffuse + 0.21 * dusk, diffuse + 0.08, diffuse + 0.17 - 0.1 * dusk);
      if (sun) key.copy(sun.color).multiplyScalar(sun.intensity / ENVIRONMENT_CONFIG.lighting.sunIntensity);
      else key.setRGB(1, 0.95 - 0.42 * dusk, 0.85 - 0.57 * dusk).multiplyScalar(1 - 0.87 * overcast);
    },
  };
}

export type ImpactLight = ReturnType<typeof createImpactLight>;
