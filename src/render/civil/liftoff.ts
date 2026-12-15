import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  PointLight,
  Sprite,
  SpriteMaterial,
  MathUtils,
  Color,
  type Camera,
} from 'three/webgpu';
import { mix, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { cloudTile } from '@/render/effects/cloud-tile';
import { CUTOFF_S, FLIGHT_SECONDS } from '@/civil/profile';
import { createRng } from '@/core/math';

function dustMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const rand = createRng(31);
  if (ctx)
    for (let i = 0; i < 170; i++) {
      const a = rand.range(0, Math.PI * 2),
        r = rand.range(2, 55),
        w = rand.range(8, 40);
      const x = 96 + r * Math.sin(a),
        y = 96 + r * Math.cos(a);
      const g = ctx.createRadialGradient(x, y, 0, x, y, w);
      g.addColorStop(0, 'rgba(255,255,251,.21)');
      g.addColorStop(1, 'rgba(240,234,225,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - w, y - w, w * 2, w * 2);
    }
  return new CanvasTexture(canvas);
}
export function liftoff() {
  const root = new Group(),
    noise = cloudTile(),
    clock = uniform(0);
  const m = new MeshBasicNodeMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const p = uv(),
    y = p.y.oneMinus();
  const n = texture(noise, p.mul(vec2(0.59, 1.6)).add(vec2(0, clock.mul(0.72)))).r;
  const radius = y.mul(0.29).add(0.137).add(n.sub(0.5).mul(y).mul(0.29));
  const u = p.x.sub(0.5).abs().div(radius);
  const core = smoothstep(0.03, 0.76, u)
    .oneMinus()
    .mul(smoothstep(0.0, 0.52, y).oneMinus());
  m.colorNode = mix(vec3(0.36, 0.29, 0.37), vec3(0.88, 1.04, 1.49), core).mul(n.mul(0.5).add(0.86));
  m.opacityNode = smoothstep(0.04, 1, u)
    .oneMinus()
    .mul(smoothstep(0.02, 1, y).oneMinus())
    .mul(n.add(0.51))
    .add(core);
  const plume = new Mesh(new PlaneGeometry(1, 1), m),
    light = new PointLight(0xffc28a, 0, 10, 2);
  const dust = new Group(),
    map = dustMap();
  const rng = createRng(1301);
  const clouds = Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.39996,
      mat = new SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        rotation: a,
        color: new Color(i % 2 ? 0xd4b793 : 0xf8eddb),
      });
    const sprite = new Sprite(mat);
    dust.add(sprite);
    return { sprite, a, jitter: rng.range(0.66, 1.24), delay: rng.range(0.01, 0.94) };
  });
  root.add(plume, dust, light);
  function update(t: number, alt: number, cam: Camera, reduced: boolean) {
    const burn = t > 0 && t < CUTOFF_S;
    plume.visible = burn;
    clock.value = reduced ? 0 : t;
    const length = 9 + MathUtils.smoothstep(alt, 0, 5000) * 8 + (reduced ? 0 : Math.sin(t * 17) * 0.45);
    plume.scale.set(5.4, length, 1);
    plume.position.y = 3.18 - length * 0.5;
    plume.rotation.y = Math.atan2(cam.position.x, cam.position.z);
    light.position.set(0, 2, 0);
    light.intensity = burn ? 58 : 0;
    const landing = t > FLIGHT_SECONDS - 2;
    dust.visible = (t > 0 && t < 12) || landing;
    if (!dust.visible) return;
    const time = landing ? (t - FLIGHT_SECONDS + 2) * 0.84 : t;
    dust.position.y = -alt;
    for (const { sprite, a, jitter, delay } of clouds) {
      const age = Math.max(0, time - delay);
      const r = (1 + age * 3.15) * jitter;
      sprite.position.set(Math.cos(a) * r + age * 0.76, 0.24 + age * 0.44 * jitter, Math.sin(a) * r);
      sprite.scale.set(4 + r * 0.87, landing ? 1.35 + age * 0.82 : 2 + age * 1.74, 1);
      sprite.material.opacity =
        MathUtils.smoothstep(age, 0, 0.66) *
        (1 - MathUtils.smoothstep(age, 2, 10)) *
        (landing ? 0.115 : 0.54);
    }
  }
  return { root, update, dispose: () => noise.dispose() };
}
