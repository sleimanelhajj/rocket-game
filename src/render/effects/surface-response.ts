/** One reusable grid. Fit the vertices once at contact, animate dust and soot in the same draw. */
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type DataTexture, type Vector3 } from 'three/webgpu';
import { float, mix, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl';
import { clamp, lerp } from '@/core';
import type { EffectsConfig } from '@/config/effects';
import type { Point3 } from './emitters';

type Height = (x: number, z: number) => number;
export type GroundPlane = (x: number, z: number, out: Vector3) => void;

export function createSurfaceResponse(cfg: EffectsConfig['surface'], tile: DataTexture, ground?: Height) {
  const outer = cfg.radiusM * 3.6;
  const geometry = new PlaneGeometry(outer * 2, outer * 2, cfg.segments, cfg.segments);
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.getAttribute('position');
  const step = (outer * 2) / cfg.segments;
  const stride = cfg.segments + 1;
  // Reuse the fitted grid for contact feathering. No terrain queries after start().
  const groundPlane: GroundPlane = (x, z, out) => {
    const u = clamp((x / mesh.scale.x + outer) / step, 0, cfg.segments);
    const v = clamp((z / mesh.scale.z + outer) / step, 0, cfg.segments);
    const col = Math.min(Math.floor(u), cfg.segments - 1);
    const row = Math.min(Math.floor(v), cfg.segments - 1);
    const i = row * stride + col;
    const a = vertices.getY(i),
      b = vertices.getY(i + 1);
    const c = vertices.getY(i + stride),
      d = vertices.getY(i + stride + 1);
    const top = lerp(a, b, u - col);
    const bottom = lerp(c, d, u - col);
    out.set(
      lerp(b - a, d - c, v - row) / (step * mesh.scale.x),
      lerp(top, bottom, v - row) - cfg.liftM,
      (bottom - top) / (step * mesh.scale.z),
    );
  };
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 1 / 255,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sweep = uniform(0),
    alpha = uniform(0),
    soot = uniform(0),
    shade = uniform(0);
  const xy = uv()
    .sub(0.5)
    .mul(2 * outer);
  const coarse = texture(tile, xy.mul(0.098));
  const fine = texture(tile, xy.mul(0.78).add(coarse.rb.mul(0.29)));
  const variation = coarse.r.sub(0.5).add(fine.r.sub(0.5).mul(0.47));
  const distance = xy.length().mul(variation.mul(0.39).add(1));
  const r = distance.div(cfg.radiusM);
  const stain = smoothstep(0.12, 1, r.add(variation.mul(0.34)))
    .oneMinus()
    .mul(fine.b.mul(0.33).add(0.62))
    .mul(soot);
  // Broken radial seams in the compacted rim, sharing both existing noise samples.
  const seams = smoothstep(0.012, 0.052, coarse.r.add(fine.b.mul(0.095)).sub(0.53).abs())
    .oneMinus()
    .mul(smoothstep(0.12, 0.38, r))
    .mul(smoothstep(0.5, 1.15, r).oneMinus())
    .mul(soot);
  const warmRim = vec3(0.13, 0.066, 0.025);
  const char = mix(vec3(0.012, 0.008, 0.006), warmRim, r.clamp());
  const wave = smoothstep(0.04, 2.1, distance.sub(sweep).add(variation.mul(3.9)).abs())
    .oneMinus()
    .mul(alpha.mul(0.42))
    .mul(coarse.b)
    .mul(smoothstep(0.1, 0.73, fine.r.add(variation)))
    .mul(float(1).sub(smoothstep(0.78, 0.99, xy.length().div(outer))));
  material.colorNode = mix(
    char.mul(seams.mul(0.85).oneMinus()),
    vec3(0.44, 0.32, 0.19),
    wave.div(wave.add(stain).max(0.001)),
  );
  const softShadow = smoothstep(0.41, 1.63, r).oneMinus().mul(shade);
  material.opacityNode = stain.add(seams.mul(0.75)).add(wave).add(softShadow).clamp();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'surface-scorch';
  mesh.renderOrder = 9;
  mesh.visible = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    groundPlane,
    start(at: Point3, scale = 1) {
      mesh.scale.set(scale, 1, scale);
      mesh.position.copy(at);
      for (let i = 0; i < vertices.count; i++) {
        const x = at.x + vertices.getX(i) * scale,
          z = at.z + vertices.getZ(i) * scale;
        const y = ground?.(x, z) ?? at.y;
        vertices.setY(i, y - at.y + cfg.liftM);
      }
      vertices.needsUpdate = true;
      mesh.visible = true;
      soot.value = alpha.value = shade.value = 0;
    },
    update(t: number, radius: number, opacity: number) {
      sweep.value = radius * 0.81;
      alpha.value = opacity;
      soot.value = Math.min(1, t * 4.5);
      shade.value = 0.39 * Math.min(1, t * 3.8) * clamp(1.8 - t, 0, 1);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
