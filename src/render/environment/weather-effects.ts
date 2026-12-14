import {
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  type Node,
  type Color,
  Vector3,
} from 'three/webgpu';
import {
  Fn,
  If,
  cameraPosition,
  mix,
  mx_noise_float,
  positionWorld,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import type { EffectsLevel } from '@/config/graphics';
import { rainAtHeight } from '@/config/sky-weather';
import { createRng } from '@/core/math';
import { createHighlandSky } from './highland-sky';

/** Add a wind-sheared veil to the existing sky pass. No extra dome, depth pass or blend draw. */
export function addHighClouds(sky: SkyMesh, horizon: Color) {
  const ridges = createHighlandSky(horizon);
  sky.material.addEventListener('dispose', ridges.dispose);
  const drift = uniform(0);
  const storm = uniform(0);
  const tint = uniform(new Vector3(1, 1, 1));
  const base = sky.material.colorNode as Node<'vec4'>;
  sky.material.colorNode = Fn(() => {
    const rgb = base.rgb.toVar();
    const dir = positionWorld.sub(cameraPosition).normalize();
    If(sky.cloudCoverage.greaterThan(0).and(dir.y.greaterThan(0.015)), () => {
      const plane = dir.xz.div(dir.y.max(0.05)).sub(vec2(0.8, 0.6).mul(drift)).mul(vec2(0.7, 2.7));
      const bands = mx_noise_float(plane).add(mx_noise_float(plane.mul(3.7)).mul(0.36));
      const opacity = smoothstep(-0.12, 0.56, bands)
        .mul(smoothstep(0.015, 0.26, dir.y))
        .mul(sky.cloudCoverage)
        .mul(0.47);
      rgb.assign(mix(rgb, tint, opacity));
    });
    // Cover the horizon too, so a rainy sky does not leave a bright seam at the waterline.
    const rainSky = mix(vec3(0.25, 0.32, 0.39), vec3(0.085, 0.115, 0.16), dir.y.clamp(0, 1));
    const skyLight = ridges.composite(rgb, dir, sky.sunPosition);
    return vec4(mix(skyLight, rainSky, storm), 1);
  })();
  return { drift, storm, tint, ridges: ridges.strength };
}

const COUNTS: Record<EffectsLevel, number> = { low: 0, medium: 320, high: 560, ultra: 768 };

/** One reusable buffer of streaks in camera-relative coordinates, still depth-tested against scenery. */
export function createRain() {
  const random = createRng(583);
  const drops = Array.from({ length: COUNTS.ultra }, () => ({
    x: random.range(-9, 9),
    y: random.range(0, 18),
    z: random.range(-9, 9),
    speed: random.range(10, 15),
    length: random.range(0.08, 0.2),
  }));
  const position = new Float32BufferAttribute(drops.length * 6, 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry().setAttribute('position', position);
  const material = new LineBasicMaterial({
    color: 0xc7d9ea,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const lines = new LineSegments(geometry, material);
  lines.name = 'rain';
  lines.visible = false;
  lines.frustumCulled = false;
  let lastTime = -1;
  let lastCount = 0;
  return {
    lines,
    update(camera: Vector3, seconds: number, rain: number, effects: EffectsLevel) {
      const wet = rainAtHeight(rain, camera.y);
      const count = COUNTS[effects];
      lines.visible = wet > 0.005 && count > 0;
      if (!lines.visible) return;
      lines.position.copy(camera);
      material.opacity = 0.26 * wet;
      geometry.setDrawRange(0, count * 2);
      if (lastTime === seconds && count <= lastCount) return;
      lastTime = seconds;
      lastCount = count;
      for (let i = 0; i < count; i++) {
        const drop = drops[i]!;
        const y = 9 - ((drop.y + seconds * drop.speed) % 18);
        const x = drop.x - y * 0.16;
        position.setXYZ(2 * i, x, y, drop.z);
        position.setXYZ(2 * i + 1, x + drop.length * 0.16, y - drop.length, drop.z);
      }
      position.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
