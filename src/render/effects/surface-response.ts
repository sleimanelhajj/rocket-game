/** One reusable grid. Fit the vertices once at contact, animate dust and soot in the same draw. */
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type DataTexture } from 'three/webgpu';
import { float, mix, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl';
import type { EffectsConfig } from '@/config/effects';
import type { Point3 } from './emitters';

type Height = (x: number, z: number) => number;

export function createSurfaceResponse(cfg: EffectsConfig['surface'], tile: DataTexture, ground?: Height) {
  const outer = cfg.radiusM * 3.6;
  const geometry = new PlaneGeometry(outer * 2, outer * 2, cfg.segments, cfg.segments);
  geometry.rotateX(-Math.PI / 2);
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
    soot = uniform(0);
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
  const warmRim = vec3(0.13, 0.066, 0.025);
  const char = mix(vec3(0.012, 0.008, 0.006), warmRim, r.clamp());
  const wave = smoothstep(0.04, 2.1, distance.sub(sweep).add(variation.mul(3.9)).abs())
    .oneMinus()
    .mul(alpha.mul(0.42))
    .mul(coarse.b)
    .mul(smoothstep(0.1, 0.73, fine.r.add(variation)))
    .mul(float(1).sub(smoothstep(0.78, 0.99, xy.length().div(outer))));
  material.colorNode = mix(char, vec3(0.44, 0.32, 0.19), wave.div(wave.add(stain).max(0.001)));
  material.opacityNode = stain.add(wave).clamp();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'surface-scorch';
  mesh.renderOrder = 9;
  mesh.visible = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    start(at: Point3) {
      const vertices = geometry.getAttribute('position');
      mesh.position.copy(at);
      for (let i = 0; i < vertices.count; i++) {
        const x = at.x + vertices.getX(i),
          z = at.z + vertices.getZ(i);
        const y = ground?.(x, z) ?? at.y;
        vertices.setY(i, y - at.y + cfg.liftM);
      }
      vertices.needsUpdate = true;
      mesh.visible = true;
      soot.value = alpha.value = 0;
    },
    update(t: number, radius: number, opacity: number) {
      sweep.value = radius * 0.81;
      alpha.value = opacity;
      soot.value = Math.min(1, t * 4.5);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
