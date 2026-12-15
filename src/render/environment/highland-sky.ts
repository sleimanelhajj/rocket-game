import { DataTexture, LinearFilter, RepeatWrapping, type Color, type Node } from 'three/webgpu';
import { atan, cameraPosition, dot, float, mix, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { createNoise2D } from '@/sim/world/noise';

const WIDTH = 1024;
const TWO_PI = 2 * Math.PI;

/** Sample two independent mountain profiles on circles so the azimuth seam is continuous.
 * RG stores the two crest heights. BA stores their respective lateral slopes for rim lighting. */
export function createRidgeProfile() {
  const noise = createNoise2D(371);
  const bytes = new Uint8ClampedArray(WIDTH * 4);
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < WIDTH; i++) {
      const angle = (i / WIDTH) * TWO_PI;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      let height = 0.47;
      for (let j = 0; j < 5; j++) {
        const f = 3.5 * 2 ** j;
        const n = noise(f * x + 17 * k, f * z);
        height += (0.44 / 2 ** j) * (0.35 - Math.abs(n));
      }
      bytes[i * 4 + k] = height * 255;
    }
    for (let i = 0; i < WIDTH; i++) {
      const at = (n: number) => bytes[((n + WIDTH) % WIDTH) * 4 + k] ?? 0;
      bytes[i * 4 + 2 + k] = 128 + (at(i + 1) - at(i - 1)) * 6;
    }
  }
  const profile = new DataTexture(new Uint8Array(bytes.buffer), WIDTH, 1);
  profile.name = 'highland-skyline';
  profile.wrapS = RepeatWrapping;
  profile.minFilter = profile.magFilter = LinearFilter;
  profile.needsUpdate = true;
  return profile;
}

type V3 = Node<'vec3'>;

/** Keep the aerial gradient continuous at the waterline. The distant ranges only
 * occupy the lowest strip of the existing dome and dissolve above the cloud deck. */
export function createHighlandSky(horizon: Color) {
  const profile = createRidgeProfile();
  const strength = uniform(1);
  const haze = uniform(horizon).rgb;
  function composite(base: V3, dir: V3, sun: V3) {
    const sky = mix(haze, base.mul(vec3(0.38, 0.56, 0.79)), smoothstep(-0.035, 0.26, dir.y));
    const az = atan(dir.x, dir.z).div(TWO_PI);
    const crests = texture(profile, vec2(az, 0.5)).level(float(0));
    const bearing = dot(vec2(dir.z, dir.x.negate()), sun.xz);
    const elevation = dir.y.add(cameraPosition.y.max(0).div(26000));
    const altitude = float(1).sub(smoothstep(300, 2100, cameraPosition.y));
    const air = strength.mul(altitude).mul(smoothstep(0, 0.075, elevation));
    function peak(height: Node<'float'>, slope: Node<'float'>, scale: number, depth: number, back: V3) {
      const top = height.mul(scale).add(0.035);
      const mask = smoothstep(-0.0015, 0.0015, top.sub(elevation));
      const ridge = float(1).sub(smoothstep(0.002, 0.037, top.sub(elevation)));
      const light = slope.sub(0.5).mul(bearing).mul(ridge).add(0.5);
      const snow = smoothstep(0.174, 0.231, elevation.add(light.mul(0.019)));
      const tint = mix(vec3(0.26, 0.37, 0.42), vec3(0.51, 0.61, 0.66), light);
      const mountain = haze.mul(mix(tint, vec3(1.13, 1.12, 1.1), snow.mul(light)));
      return mix(back, mountain, mask.mul(air).mul(depth));
    }
    const far = peak(crests.r, crests.b, 0.202, 0.63, sky);
    return peak(crests.g, crests.a, 0.145, 0.8, far);
  }
  return { composite, strength, dispose: () => profile.dispose() };
}
