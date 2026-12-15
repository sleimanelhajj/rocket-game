import {
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  Uint8BufferAttribute,
  type Node,
  type Color,
  Vector3,
} from 'three/webgpu';
import {
  Fn,
  If,
  cameraPosition,
  dot,
  float,
  mix,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import type { EffectsLevel } from '@/config/graphics';
import { rainAtHeight } from '@/config/sky-weather';
import { createRng, lerp } from '@/core/math';
import { createHighlandSky } from './highland-sky';

/** Bake a seamless 16 KiB field once per dome instead of evaluating several
 * noise octaves per pixel. Each lattice wraps across both axes independently. */
export function createCloudField() {
  const size = 128;
  const random = createRng(37110);
  const field = new Float32Array(size * size);
  const ease = (n: number) => n * n * (3 - 2 * n);
  let amplitude = 0.31;
  for (let n = 4; n <= size; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => random.range(-1, 1));
    const get = (x: number, y: number) => grid[(y % n) * n + (x % n)]!;
    for (let y = 0; y < size; y++) {
      const v = (y * n) / size;
      const j = Math.floor(v);
      for (let x = 0; x < size; x++) {
        const u = (x * n) / size;
        const i = Math.floor(u);
        const t = ease(u - i);
        const top = lerp(get(i, j), get(i + 1, j), t);
        const bottom = lerp(get(i, j + 1), get(i + 1, j + 1), t);
        field[y * size + x]! += amplitude * lerp(top, bottom, ease(v - j));
      }
    }
    amplitude *= 0.59;
  }
  const bytes = Uint8ClampedArray.from(field, (x) => 127 + x * 255);
  const map = new DataTexture(new Uint8Array(bytes.buffer), size, size, RedFormat);
  map.name = 'upper-cloud-density';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Add a wind-sheared veil to the existing sky pass. No extra dome, depth pass or blend draw. */
export function addHighClouds(sky: SkyMesh, horizon: Color) {
  const ridges = createHighlandSky(horizon);
  const field = createCloudField();
  sky.material.addEventListener('dispose', () => field.dispose());
  sky.material.addEventListener('dispose', ridges.dispose);
  const drift = uniform(0);
  const storm = uniform(0);
  const tint = uniform(new Vector3(1, 1, 1));
  const base = sky.material.colorNode as Node<'vec4'>;
  sky.material.colorNode = Fn(() => {
    const dir = positionWorld.sub(cameraPosition).normalize();
    const towardSun = dot(dir, sky.sunPosition).max(0).pow(6);
    const amber = float(1).sub(smoothstep(0.09, 0.41, sky.sunPosition.y));
    const radiance = base.rgb.mul(mix(vec3(1), vec3(1.35, 0.63, 0.28), amber));
    const rgb = radiance.add(vec3(1.5, 0.46, 0.1).mul(amber).mul(towardSun));
    // Blend to the same horizon as the water and distance fog, including in a storm.
    const ceiling = mix(uniform(horizon).rgb, vec3(0.061, 0.081, 0.107), smoothstep(0, 0.52, dir.y));
    const skyLight = mix(ridges.composite(rgb, dir, sky.sunPosition), ceiling, storm).toVar();
    If(sky.cloudCoverage.greaterThan(0).and(dir.y.greaterThan(0.06)), () => {
      const plane = dir.xz.div(dir.y.add(0.35)).sub(vec2(0.8, 0.6).mul(drift)).mul(0.43);
      const banks = texture(field, plane).level(float(0)).r;
      const wisps = texture(field, plane.mul(4.2).add(vec2(0.21, drift.mul(0.37)))).level(float(0)).r;
      const bands = banks.add(wisps.sub(0.5).mul(0.37));
      const veil = smoothstep(0.39, 0.64, bands);
      const edge = veil.mul(float(1).sub(veil)).mul(4);
      // Sample into the light to distinguish bright rims from deep undersides.
      const sunward = texture(field, plane.add(sky.sunPosition.xz.mul(0.055))).level(float(0)).r;
      const light = bands.sub(sunward).mul(1.32).add(0.94).sub(bands.mul(0.56));
      const rim = edge.mul(towardSun.mul(0.94).add(0.26));
      const cloud = tint.mul(light.add(rim).max(0.2));
      const rainSky = ceiling.mul(light.mul(1.3).add(0.22).max(0.37));
      const opacity = smoothstep(0.06, 0.27, dir.y).mul(sky.cloudCoverage);
      const sunny = mix(skyLight, cloud, veil.mul(opacity));
      skyLight.assign(mix(sunny, rainSky, storm.mul(opacity)));
    });
    return vec4(skyLight, 1);
  })();
  return { drift, storm, tint, ridges: ridges.strength };
}

const COUNTS: Record<EffectsLevel, number> = { low: 128, medium: 464, high: 896, ultra: 1344 };
const wrap = (x: number) => x - 18 * Math.floor((x + 9) / 18);

/** One reusable buffer of streaks in camera-relative coordinates, still depth-tested against scenery. */
export function createRain() {
  const random = createRng(583);
  const drops = Array.from({ length: COUNTS.ultra }, () => ({
    x: random.range(-9, 9),
    y: random.range(0, 18),
    z: random.range(-9, 9),
    speed: random.range(7, 11),
    length: random.range(0.005, 0.021),
  }));
  const position = new Float32BufferAttribute(drops.length * 6, 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry().setAttribute('position', position);
  const colours = new Uint8BufferAttribute(drops.length * 8, 4, true);
  for (let i = 0; i < drops.length; i++) {
    // More fine drops than bright near-camera tracks. Vary the glint as
    // well as length so a shower doesn't resemble a layer of white dashes.
    const alpha = i % 5 === 0 ? random.range(0.5, 0.86) : random.range(0.19, 0.49);
    colours.setXYZW(i * 2, 1, 1, 1, alpha * 0.18);
    colours.setXYZW(i * 2 + 1, 1, 1, 1, alpha);
  }
  geometry.setAttribute('color', colours);
  const material = new LineBasicMaterial({
    color: 0xe2edf5,
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    fog: false,
  });
  const lines = new LineSegments(geometry, material);
  lines.name = 'rain';
  lines.visible = false;
  lines.frustumCulled = false;
  let lastTime = -1;
  let lastCount = 0;
  let wind = 0.5;
  const lastCamera = new Vector3();
  const relative = new Vector3();
  const offset = new Vector3();
  return {
    lines,
    setWind(strength: number) {
      wind = strength;
    },
    update(camera: Vector3, seconds: number, rain: number, effects: EffectsLevel) {
      const wet = rainAtHeight(rain, camera.y);
      const count = COUNTS[effects];
      lines.visible = wet > 0.005 && count > 0;
      if (!lines.visible) {
        lastTime = -1;
        return;
      }
      lines.position.copy(camera);
      material.opacity = 0.44 * Math.sqrt(wet) + 0.39 * wet * wet;
      geometry.setDrawRange(0, count * 2);
      if (lastTime === seconds && count <= lastCount) return;
      const dt = lastTime < 0 ? 0 : seconds - lastTime;
      // Follow slow camera moves in world space. Limit apparent velocity on fast
      // flights and ignore camera cuts, which would turn the rain into long bars.
      relative.subVectors(lastCamera, camera);
      if (dt <= 0 || dt > 0.2 || relative.lengthSq() > 400) relative.set(0, 0, 0);
      else relative.divideScalar(dt).clampLength(0, 16);
      relative.x += 3.6 * wind;
      relative.z += 2.7 * wind;
      offset.addScaledVector(relative, dt);
      lastCamera.copy(camera);
      lastTime = seconds;
      lastCount = count;
      for (let i = 0; i < count; i++) {
        const drop = drops[i]!;
        const y = wrap(drop.y + offset.y - seconds * drop.speed);
        const x = wrap(drop.x + offset.x);
        const z = wrap(drop.z + offset.z);
        // Shorten very near streaks before they can fill the screen.
        const t = drop.length * Math.min(1, (x * x + y * y + z * z) * 0.22);
        position.setXYZ(2 * i, x, y, z);
        position.setXYZ(2 * i + 1, x + relative.x * t, y + (relative.y - drop.speed) * t, z + relative.z * t);
      }
      position.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
