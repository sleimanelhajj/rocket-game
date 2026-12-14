/** Cosmetic ground interaction. The ring at the waterline is reused for each splash. */
import {
  Color,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  OctahedronGeometry,
  Vector3,
  Matrix4,
} from 'three/webgpu';
import type { EffectsLevel } from '@/config/graphics';
import type { EffectsConfig } from '@/config/effects';
import { createSurfaceResponse } from './surface-response';
import { createRng } from '@/core';
import type { Point3 } from './emitters';
const counts = { low: 0, medium: 10, high: 22, ultra: 36 };
export function impactDetail(tier: EffectsLevel, t: number) {
  return {
    sparks: counts[tier],
    radius: 1 + 14 * (1 - Math.exp(-t * 3.2)),
    alpha: Math.min(1, t * 9) * Math.max(0, 1 - t / 1.35) ** 2,
  };
}
function wake() {
  const n = 128,
    bytes = new Uint8Array(n * n * 4);
  const rng = createRng(129);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) / 64 - 1,
      y = (Math.floor(i / n) + 0.5) / 64 - 1,
      a = Math.atan2(y, x);
    const r =
      Math.hypot(x, y) + 0.026 * Math.sin(a * 8) + 0.013 * Math.sin(a * 21) + 0.009 * Math.cos(a * 37);
    const edge = Math.exp(-((r - 0.8) ** 2) * 174) + 0.28 * Math.exp(-((r - 0.68) ** 2) * 60);
    bytes.set(
      [255, 255, 255, Math.min(255, edge * rng.range(142, 226) * (1 + 0.18 * Math.cos(15 * a)))],
      i * 4,
    );
  }
  const tex = new DataTexture(bytes, n, n);
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export function createImpactDetail(
  cfg: EffectsConfig['surface'],
  tile: DataTexture,
  ground?: (x: number, z: number) => number,
) {
  const group = new Group();
  group.name = 'ground-wake';
  const map = wake();
  const patch = createSurfaceResponse(cfg, tile, ground);
  const foam = new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      color: 0xe8faff,
      map,
      transparent: true,
      depthWrite: false,
      alphaTest: 1 / 255,
      side: DoubleSide,
    }),
  );
  foam.name = 'surface-foam';
  foam.rotation.x = -Math.PI / 2;
  foam.renderOrder = 10;
  foam.position.y = 0.13;
  const sparks = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
    }),
    counts.ultra,
  );
  sparks.frustumCulled = false;
  sparks.name = 'impact-fragments';
  sparks.renderOrder = 14;
  const rng = createRng(2946);
  const streaks = Array.from({ length: counts.ultra }, () => {
    const a = rng.range(0, 2 * Math.PI);
    const speed = rng.range(6, 25);
    return {
      x: speed * Math.sin(a),
      y: rng.range(3, 15),
      z: speed * Math.cos(a),
      life: rng.range(0.45, 1.28),
      width: rng.range(0.018, 0.05),
    };
  });
  group.add(foam, sparks);
  group.visible = false;
  const axis = new Vector3(0, 1, 0),
    dir = new Vector3(),
    pos = new Vector3(),
    scale = new Vector3();
  const mat = new Matrix4(),
    rotation = new Quaternion(),
    tint = new Color();
  let age = 0;
  let wet = false;
  let floor = 0;
  function update(dt: number, tier: EffectsLevel) {
    if (!group.visible) return;
    age += Math.max(0, dt);
    if (wet) {
      foam.visible = age < cfg.foamLifeS;
      foam.scale.setScalar(1 + 12 * (1 - Math.exp(-age * 1.45)));
      foam.material.opacity = Math.min(1, age * 12) * Math.max(0, 1 - age / cfg.foamLifeS);
      group.visible = foam.visible;
      return;
    }
    const state = impactDetail(tier, age);
    patch.update(age, state.radius, state.alpha * (tier === 'low' ? 0.4 : 0.87));
    if (age >= 1.35) {
      group.visible = false;
      sparks.visible = false;
      return;
    }
    sparks.count = 0;
    const drag = Math.exp(-age * 1.85),
      d = (1 - drag) / 1.85;
    for (let i = 0; i < state.sparks; i++) {
      const p = streaks[i]!,
        f = 1 - age / p.life;
      pos.set(d * p.x, 0.26 + age * (p.y - 11 * age), d * p.z);
      if (f <= 0 || pos.y < floor + 0.04) continue;
      dir.set(drag * p.x, p.y - 22 * age, drag * p.z);
      const chip = i % 3 === 0;
      const width = p.width * (chip ? 2.2 : 1);
      scale.set(width, chip ? width * 1.6 : 0.065 + dir.length() * 0.029 * f, width);
      rotation.setFromUnitVectors(axis, dir.normalize());
      sparks.setMatrixAt(sparks.count, mat.compose(pos, rotation, scale));
      if (chip) tint.setRGB(0.14 * f, 0.09 * f, 0.055 * f);
      else tint.setRGB(4 * f, 1.55 * f * f, 0.4 * f ** 4);
      sparks.setColorAt(sparks.count++, tint);
    }
    sparks.visible = sparks.count > 0;
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }
  return {
    group,
    mark: patch.mesh,
    update,
    start(at: Point3, water: boolean, floorOffset = 0) {
      age = 0;
      wet = water;
      foam.visible = water;
      sparks.visible = false;
      floor = floorOffset;
      if (!water) patch.start({ x: at.x, y: at.y + floorOffset, z: at.z });
      group.position.copy(at);
      group.visible = true;
    },
    reset() {
      group.visible = false;
      foam.visible = sparks.visible = patch.mesh.visible = false;
    },
    dispose() {
      group.removeFromParent();
      patch.dispose();
      foam.geometry.dispose();
      foam.material.dispose();
      map.dispose();
      sparks.dispose();
      sparks.material.dispose();
      sparks.geometry.dispose();
    },
  };
}
