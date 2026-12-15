import {
  BackSide,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  RepeatWrapping,
  SphereGeometry,
} from 'three/webgpu';
import {
  cameraPosition,
  positionWorld,
  smoothstep,
  mix,
  uniform,
  texture,
  vec2,
  vec3,
  float,
  dot,
  atan,
} from 'three/tsl';
import { createNoise2D } from '@/sim/world/noise';
import { createRidgeProfile } from '@/render/environment/highland-sky';

// Seamless fBm tile, with a separate ridged channel for arid valleys seen from above.
function landscapeNoise() {
  const n = 512,
    data = new Uint8ClampedArray(n * n * 4),
    noise = createNoise2D(13102020);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n;
      let sum = 0,
        ridge = 0,
        amplitude = 0.58;
      for (let i = 0; i < 7; i++) {
        const freq = 7 * 2 ** i;
        const at = (a: number, b: number) => noise(a * freq + 7, b * freq + 27);
        const part =
          (at(u, v) * (1 - u) + at(u - 1, v) * u) * (1 - v) +
          (at(u, v - 1) * (1 - u) + at(u - 1, v - 1) * u) * v;
        sum += part * amplitude;
        ridge += Math.abs(part) * amplitude;
        amplitude *= 0.62;
      }
      const p = 4 * (y * n + x);
      data[p] = 127 + sum * 380;
      data[p + 1] = ridge * 623;
      data[p + 2] = 0;
      data[p + 3] = 255;
    }
  const map = new DataTexture(new Uint8Array(data.buffer), n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export function createAtmosphere() {
  const clouds = landscapeNoise(),
    ridges = createRidgeProfile();
  const height = uniform(0);
  const direction = positionWorld.sub(cameraPosition).normalize();
  const vertical = direction.y;
  const space = smoothstep(4500, 44500, height);
  const dip = height.div(6371000).mul(2).sqrt();
  const above = vertical.add(dip);
  const skyDay = mix(
    vec3(0.89, 1.16, 1.39),
    vec3(0.036, 0.205, 0.49),
    smoothstep(-0.095, 0.45, vertical).pow(0.55),
  );
  const sun = dot(direction, vec3(-0.473, 0.709, 0.524)).clamp();
  const skySun = vec3(1.4, 1.07, 0.68).mul(
    sun
      .pow(14)
      .mul(0.3)
      .add(smoothstep(0.9998, 0.99999, sun).mul(4)),
  );
  const blue = above.max(0).mul(-29).exp();
  const black = vec3(0.00055, 0.0012, 0.0038).add(vec3(0.022, 0.26, 1.1).mul(blue));
  const cloudUV = direction.xz.div(vertical.abs().add(0.019)).mul(vec2(0.046, 0.082));
  const cirrus = texture(clouds, cloudUV)
    .r.mul(0.81)
    .add(texture(clouds, cloudUV.mul(3.7)).g.mul(0.19));
  const wisps = smoothstep(0.52, 0.96, cirrus)
    .mul(0.61)
    .mul(smoothstep(0.028, 0.17, vertical));
  const air = mix(skyDay, vec3(1.25, 1.25, 1.21), wisps);
  const light = mix(air, black, space).add(skySun);
  // At height the ray tangent to the planet drops below the horizontal.
  const layer = direction.xz.mul(height.add(2600).div(320000)).div(vertical.negate().max(0.009));
  const shelf = texture(clouds, layer.mul(0.63)).rg;
  const flats = texture(clouds, layer.mul(3.7).add(shelf.mul(0.067))).rg;
  const detail = texture(clouds, layer.mul(28)).rg;
  const vegetation = shelf.r.mul(0.5).add(flats.r.mul(0.36)).add(detail.r.mul(0.14));
  const mesas = flats.g.mul(0.7).add(detail.g.mul(0.3));
  const rock = mix(vec3(0.3, 0.159, 0.089), vec3(0.64, 0.455, 0.254), mesas);
  const ground = mix(rock, vec3(0.09, 0.102, 0.066), smoothstep(0.43, 0.78, vegetation));
  const vapor = texture(clouds, layer.mul(1.45).add(0.4)).r.mul(0.68).add(detail.r.mul(0.32));
  const surface = mix(ground, vec3(1.46, 1.51, 1.56), smoothstep(0.55, 0.84, vapor).mul(space));
  const haze = above.min(0).mul(4.6).exp();
  const earth = mix(surface, vec3(0.19, 0.46, 0.79), haze.mul(0.85)).add(
    vec3(0.012, 0.054, 0.125).mul(space),
  );
  const rim = above
    .abs()
    .mul(-178)
    .exp()
    .mul(space)
    .mul(vec3(0.6, 1.15, 1.86));
  const desert = ground.mul(vec3(0.7, 0.76, 0.8)).add(vec3(0.22, 0.19, 0.148));
  const lowHorizon = mix(desert, vec3(0.78, 0.87, 0.96), above.min(0).mul(5.4).exp());
  const terrain = mix(lowHorizon, earth, smoothstep(1000, 15000, height));
  const base = mix(terrain, light, smoothstep(-0.009, 0.003, above)).add(rim);
  const az = atan(direction.x, direction.z).div(Math.PI * 2);
  const peaks = texture(ridges, vec2(az, 0.5)).level(float(0));
  const elevation = vertical.add(height.div(21000));
  const far = smoothstep(-0.001, 0.001, peaks.r.mul(0.105).add(0.012).sub(elevation));
  const near = smoothstep(-0.001, 0.001, peaks.g.mul(0.069).sub(elevation));
  const ridge = mix(vec3(0.32, 0.361, 0.414), vec3(0.58, 0.51, 0.439), peaks.b);
  const hills = mix(
    mix(base, ridge, far.mul(0.62)),
    vec3(0.34, 0.287, 0.25).add(peaks.a.mul(0.09)),
    near.mul(0.86),
  );
  const mat = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  mat.colorNode = mix(
    base,
    hills,
    smoothstep(-0.04, 0.009, elevation).mul(smoothstep(0, 1800, height).oneMinus()),
  );
  const sky = new Mesh(new SphereGeometry(3100, 48, 28), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  return {
    sky,
    height,
    dispose() {
      clouds.dispose();
      ridges.dispose();
    },
  };
}
