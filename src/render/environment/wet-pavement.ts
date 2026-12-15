import type { MeshStandardNodeMaterial, Node } from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  cameraPosition,
  cameraViewMatrix,
  dFdx,
  dFdy,
  dot,
  float,
  fract,
  mix,
  normalWorldGeometry,
  positionGeometry,
  positionWorld,
  reflect,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { REFLECTION_WIDTH } from './wet-local';
import type { WetUniforms } from './wet-uniforms';

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;
type Kind = 'concrete' | 'asphalt' | 'gravel';

/** Intersecting wave packets. A pair of opposite slopes bends both local light
 * and the sky reflection. The short-lived centre splash has a separate lifetime. */
function rainWaves(u: WetUniforms, distance: F) {
  const p = positionWorld.xz;
  const near = float(1).sub(smoothstep(9, 32, distance));
  function impulse(coords: V2, rate: number) {
    const drop = texture(u.atlas, coords).level(float(0));
    const centre = drop.gb.sub(128 / 255).mul(255 / 200);
    const radius = centre.length();
    const cell = abs(fract(coords.mul(16)).sub(0.5));
    const gate = float(1).sub(smoothstep(0.43, 0.47, cell.x.max(cell.y)));
    const age = fract(drop.a.add(u.weather.z.mul(rate)));
    const wave = radius.sub(age.mul(0.43));
    const crest = (offset: number) => float(1).sub(smoothstep(0, 0.046, abs(wave.add(offset))));
    const packet = crest(0).sub(crest(0.047)).add(crest(0.094).mul(0.53));
    const amp = packet.mul(float(1).sub(smoothstep(0.12, 0.72, age))).mul(0.079);
    const splash = float(1)
      .sub(smoothstep(0, 0.066, radius))
      .mul(float(1).sub(smoothstep(0, 0.17, age)));
    return vec3(centre.div(radius.max(0.035)).mul(amp), splash).mul(gate);
  }
  return Fn(() => {
    const waves = vec3(0).toVar();
    If(u.rain.greaterThan(0.001).and(near.greaterThan(0)).and(u.quality.greaterThan(0)), () => {
      waves.assign(impulse(p.div(8.6), 1.23));
      If(u.quality.greaterThan(1), () => {
        const second = impulse(vec2(p.y, p.x.negate()).div(6.7), 1.79);
        waves.addAssign(vec3(second.y.negate(), second.x, second.z));
      });
    });
    return waves.mul(u.rain.mul(near));
  })();
}

/** A low-frequency reflection of the moving sky, layered over the scene's
 * filtered environment. Directional glints and transient lights go through PBR. */
function reflectedSky(u: WetUniforms, normal: V3, film: F, pool: F, splash: F, slab: boolean) {
  const view = cameraPosition.sub(positionWorld).normalize();
  const ray = reflect(view.negate(), normal);
  const incident = float(1).sub(dot(view, normal).clamp(0, 1));
  const f = incident.mul(incident);
  const fresnel = f.mul(f).mul(incident).mul(0.94).add(0.047);
  return Fn(() => {
    const sky = u.horizon.toVar();
    If(pool.greaterThan(0.003).and(u.quality.greaterThan(0)), () => {
      const cloudPlane = ray.xz
        .div(ray.y.max(0.08))
        .mul(0.13)
        .sub(vec2(8.8, 6.6).mul(u.weather.z.div(3900)));
      const cloud = texture(u.atlas, cloudPlane).level(float(1)).r;
      const ridge = texture(u.atlas, ray.xz.mul(1.17)).level(float(0)).r.mul(0.25).add(0.055);
      const open = smoothstep(-0.027, 0.032, ray.y.sub(ridge));
      const body = mix(vec3(0.31, 0.52, 0.85), vec3(0.63, 0.69, 0.72), u.weather.y);
      const light = smoothstep(0.33, 0.68, cloud).mul(u.weather.y);
      const gradient = mix(vec3(1), body, smoothstep(0.12, 0.76, ray.y)).add(light.mul(0.81));
      const halo = smoothstep(0.9, 1, dot(ray, u.sun)).mul(float(1).sub(u.weather.y.mul(0.83)));
      sky.mulAssign(mix(vec3(0.16, 0.22, 0.23), gradient.add(vec3(1.46, 1.03, 0.67).mul(halo)), open));
      if (slab) {
        const localUV = positionGeometry.xz.add(normal.xz.mul(5.8)).div(REFLECTION_WIDTH).add(0.5);
        const local = texture(u.local.map, localUV).level(float(0));
        const tint = local.rgb
          .mul(vec3(0.82, 0.74, 0.63))
          .mul(u.horizon)
          .add(0.012);
        sky.assign(mix(sky, tint, local.a));
      }
    });
    const weight = pool.mul(0.94).add(film.mul(0.11));
    return sky.mul(weight.mul(fresnel)).add(u.horizon.mul(splash.mul(film).mul(0.76)));
  })();
}

export function wetPavement(
  material: MeshStandardNodeMaterial,
  u: WetUniforms,
  kind: Kind,
  albedo: Node<'vec4'>,
  roughness: F,
  normal: V3,
  pores: F,
) {
  const gravel = kind === 'gravel';
  const slab = kind === 'concrete';
  const p = positionWorld.xz;
  const distance = cameraPosition.sub(positionWorld).length();
  const wet = u.weather.x;
  // A water table crossing depressions first leaves broken, receding margins.
  // The two world scales do not share a repeat. The scan controls the final lip.
  const waterMask = Fn(() => {
    const mask = vec3(0).toVar();
    const grain = pores.toVar();
    const broad = p.div(21.2);
    const fine = vec2(p.y, p.x.negate()).div(5.7);
    const dx = dFdx(broad).toVar(),
      dy = dFdy(broad).toVar();
    const sx = dFdx(fine).toVar(),
      sy = dFdy(fine).toVar();
    If(wet.greaterThan(0.0001), () => {
      const macro = texture(u.atlas, broad).grad(dx, dy).r;
      const micro = texture(u.atlas, fine).grad(sx, sy).r;
      const lane = abs(uv().x.sub(0.5));
      const rut = slab ? float(0) : float(1).sub(smoothstep(0.018, 0.084, abs(lane.sub(0.24))));
      const crown = slab ? float(0) : float(1).sub(smoothstep(0.02, 0.21, lane));
      const valley = macro.mul(0.7).add(micro.mul(0.3)).add(grain).add(rut.mul(0.096)).sub(crown.mul(0.11));
      const slope = float(1).sub(normalWorldGeometry.y);
      const level = float(1).sub(smoothstep(0.00032, 0.006, slope));
      const close = float(1).sub(smoothstep(48, 160, distance));
      const table = valley.add(wet.mul(0.51)).sub(gravel ? 1.155 : slab ? 1.02 : 1.06);
      const pool = smoothstep(-0.024, 0.031, table)
        .mul(level)
        .mul(close)
        .mul(smoothstep(0.2, 0.8, wet));
      const film = wet.mul(valley.mul(0.57).add(0.66).clamp(0.56, 1));
      mask.assign(vec3(pool, film, micro));
    });
    return mask;
  })();
  const pool = waterMask.x,
    film = waterMask.y,
    micro = waterMask.z;
  const soaked = film.mul(gravel ? 0.58 : slab ? 0.36 : 0.43).add(pool.mul(0.18));
  material.colorNode = vec4(albedo.rgb.mul(float(1).sub(soaked)), albedo.a);
  const wetRoughness = roughness.mul(gravel ? 0.53 : 0.31).add(0.082);
  const gloss = micro
    .mul(0.045)
    .add(gravel ? 0.206 : 0.078)
    .add(u.rain.mul(0.028));
  material.roughnessNode = mix(mix(roughness, wetRoughness, film), gloss, pool);
  const wave = rainWaves(u, distance);
  const water = vec3(wave.x, 1, wave.y).normalize();
  const flattened = cameraViewMatrix.mul(vec4(water, 0)).xyz;
  material.normalNode = mix(normal, flattened, pool.mul(0.975)).normalize();
  material.emissiveNode = reflectedSky(u, water, film, gravel ? pool.mul(0.58) : pool, wave.z, slab);
}
