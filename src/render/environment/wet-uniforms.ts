import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Vector3,
  type Color,
  type Node,
  type Scene,
} from 'three/webgpu';
import { createLocalReflection } from './wet-local';
import { uniform } from 'three/tsl';
import type { EffectsLevel } from '@/config/graphics';
import type { SkyState } from '@/config/sky-weather';
import { createRng } from '@/core/math';

const SIDE = 256;
const CELL = 16;

/** Seamless low spots and rain impulses. R is a five-octave height field.
 * GB encode an offset from the nearest cell's jittered drop centre, A its clock.
 * The wave dies before the cell edge, so neighbouring clocks never bleed together. */
export function surfaceAtlas() {
  const rng = createRng(95137);
  const h = new Float32Array(SIDE * SIDE);
  const bytes = new Uint8ClampedArray(h.length * 4);
  for (let n = 6, amp = 84; n <= 96; n *= 2, amp *= 0.61) {
    const grid = Float32Array.from({ length: n * n }, () => rng.next() * 2 - 1);
    const at = (x: number, y: number) => grid[(x % n) + (y % n) * n]!;
    for (let y = 0; y < SIDE; y++) {
      const v = (y * n) / SIDE;
      const j = Math.floor(v);
      const b = (v - j) ** 2 * (3 - 2 * (v - j));
      for (let x = 0; x < SIDE; x++) {
        const u = (x * n) / SIDE;
        const i = Math.floor(u);
        const a = (u - i) ** 2 * (3 - 2 * (u - i));
        const low = at(i, j) * (1 - a) + at(i + 1, j) * a;
        const high = at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a;
        h[x + y * SIDE]! += amp * (low + (high - low) * b);
      }
    }
  }
  for (let row = 0; row < SIDE; row += CELL) {
    for (let col = 0; col < SIDE; col += CELL) {
      const cx = rng.range(0.37, 0.63);
      const cy = rng.range(0.37, 0.63);
      const phase = rng.next();
      for (let j = 0; j < CELL; j++) {
        for (let i = 0; i < CELL; i++) {
          const k = (row + j) * SIDE + col + i;
          bytes[4 * k] = 128 + h[k]!;
          bytes[4 * k + 1] = 128 + ((i + 0.5) / CELL - cx) * 200;
          bytes[4 * k + 2] = 128 + ((j + 0.5) / CELL - cy) * 200;
          bytes[4 * k + 3] = phase * 255;
        }
      }
    }
  }
  const map = new DataTexture(new Uint8Array(bytes.buffer), SIDE, SIDE);
  map.name = 'surface-relief-rain';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

type Weather = Node<'vec3'>;
const byWeather = new WeakMap<Weather, WetUniforms>();
const byScene = new WeakMap<Scene, Weather>();
const detail = { low: 0, medium: 1, high: 2, ultra: 3 };
function makeUniforms(scene: Scene, weather: Weather) {
  return {
    weather,
    atlas: surfaceAtlas(),
    local: createLocalReflection(scene),
    sun: uniform(new Vector3(0, 1, 0)),
    horizon: uniform(new Vector3()),
    rain: uniform(0),
    quality: uniform(0),
    damp: false,
  };
}
export type WetUniforms = ReturnType<typeof makeUniforms>;
export const wetFor = (weather?: Weather) => weather && byWeather.get(weather);
export const roadWeather = (scene: Scene) => wetFor(byScene.get(scene));

/** All ground materials share one set of bindings and two small textures per island. */
export function createWetSurfaces(scene: Scene, weather: Weather) {
  const u = makeUniforms(scene, weather);
  byScene.set(scene, weather);
  byWeather.set(weather, u);
  return {
    update(state: SkyState, sun: Vector3, horizon: Color, effects: EffectsLevel) {
      u.sun.value.copy(sun);
      u.horizon.value.set(horizon.r, horizon.g, horizon.b).multiplyScalar(0.66 + 0.54 * state.daylight);
      u.rain.value = state.rain;
      u.damp = state.wetness > 0.21;
      u.quality.value = detail[effects];
    },
    focus(camera: Vector3) {
      if (u.quality.value > 0 && u.damp) u.local.update(camera);
    },
    dispose() {
      if (byScene.get(scene) === weather) byScene.delete(scene);
      byWeather.delete(weather);
      u.atlas.dispose();
      u.local.map.dispose();
    },
  };
}
