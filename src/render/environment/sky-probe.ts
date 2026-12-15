import {
  DataTexture,
  EquirectangularReflectionMapping,
  LinearFilter,
  LinearSRGBColorSpace,
  RepeatWrapping,
  type Scene,
} from 'three/webgpu';
import { DEG2RAD, inverseLerp, lerp } from '@/core/math';
import type { LightingConfig } from '@/config/environment';
import { skyAt, type SkyState } from '@/config/sky-weather';

const WIDTH = 256;
const HEIGHT = WIDTH / 2;

/** Equirectangular radiance. Longitude +π/2 looks along +Z before scene rotation.
 * Keep the sun broad here. The moving directional light owns the specular disc. */
function daylightProbe() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    const h = Math.sin(Math.PI * ((y + 0.5) / HEIGHT - 0.5));
    const upper = Math.sqrt(Math.max(0, h));
    const lower = inverseLerp(-1, 0, h);
    for (let x = 0; x < WIDTH; x++) {
      const az = ((x + 0.5) / WIDTH - 0.5) * 2 * Math.PI;
      const horizon = 0.026 + 0.021 * Math.sin(az * 8) + 0.01 * Math.sin(az * 19);
      const sky = inverseLerp(horizon - 0.022, horizon + 0.016, h);
      const glow = Math.pow(Math.max(0, Math.sin(az)), 7) * Math.exp(-((h - 0.34) ** 2) * 7);
      const i = (WIDTH * y + x) * 4;
      pixels[i] = lerp(23 + 17 * lower, 182 - 144 * upper + 140 * glow, sky);
      pixels[i + 1] = lerp(21 + 20 * lower, 203 - 119 * upper + 90 * glow, sky);
      pixels[i + 2] = lerp(15 + 20 * lower, 218 - 67 * upper + 38 * glow, sky);
      pixels[i + 3] = 255;
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), WIDTH, HEIGHT);
  map.name = 'highland-daylight';
  map.mapping = EquirectangularReflectionMapping;
  map.colorSpace = LinearSRGBColorSpace;
  map.magFilter = map.minFilter = LinearFilter;
  map.wrapS = RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

/** Three caches one PMREM per source. Sky changes only affect scene uniforms. */
export function createSkyProbe(scene: Scene, lighting: LightingConfig) {
  const previous = scene.environment;
  const rotation = scene.environmentRotation.clone();
  const intensity = scene.environmentIntensity;
  let probe: DataTexture | undefined;
  let state = skyAt('auto', 'auto', 0, lighting);
  function restore() {
    scene.environment = previous;
    scene.environmentRotation.copy(rotation);
    scene.environmentIntensity = intensity;
  }
  function update(next: SkyState) {
    state = next;
    if (!probe || scene.environment !== probe) return;
    scene.environmentRotation.set(0, state.azimuthDeg * DEG2RAD, 0);
    // A passing shower dims distant reflections. Once it clears, wet surfaces
    // pick up the bright sky again, without rebuilding the filtered environment.
    scene.environmentIntensity =
      (0.34 + 0.34 * state.daylight) * (1 - 0.16 * state.cloud ** 2 - 0.16 * state.rain - 0.07 * state.mist);
  }
  return {
    update,
    setEnabled(enabled: boolean) {
      if (!enabled) return restore();
      probe ??= daylightProbe();
      scene.environment = probe;
      update(state);
    },
    dispose() {
      restore();
      probe?.dispose();
    },
  };
}
