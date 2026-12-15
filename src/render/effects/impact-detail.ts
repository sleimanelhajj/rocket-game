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
import type { ImpactLight } from './impact-light';
import { VEGETATION_CONFIG } from '@/config/vegetation';
import { createRng } from '@/core';
import type { Point3 } from './emitters';
const counts = { low: 0, medium: 10, high: 22, ultra: 36 };
const GROUP_SIZE = 8;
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
  lighting: ImpactLight,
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
    counts.ultra * GROUP_SIZE,
  );
  // Allocate the colour buffer before compileAsync, not on the first visible frame.
  sparks.setColorAt(0, new Color(1, 1, 1));
  sparks.frustumCulled = false;
  sparks.name = 'impact-fragments';
  sparks.renderOrder = 14;
  const rng = createRng(2946);
  const streaks = Array.from({ length: counts.ultra }, (_, i) => {
    const a = rng.range(0, 2 * Math.PI);
    const speed = rng.range(12, 33);
    const lift = rng.range(5, 18);
    return Array.from({ length: GROUP_SIZE }, (_, j) => {
      const angle = a + rng.range(-0.13, 0.13);
      const reach = speed * rng.range(0.72, 1.14);
      return {
        lingering: j === GROUP_SIZE - 1 && i % 3 !== 0,
        x: reach * Math.sin(angle),
        y: lift + rng.range(-2.7, 2.7),
        z: reach * Math.cos(angle),
        life: rng.range(0.39, 1.25),
        delay: j ? rng.range(0, 0.18) : 0,
        width: rng.range(0.01, 0.022) * (j ? 0.76 : 1.54),
        chip: i % 4 === 0 && j < 3,
        length: j ? rng.range(0.0015, 0.006) : rng.range(0.008, 0.016),
      };
    });
  }).flat();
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
    patch.update(age, state.radius, state.alpha * lighting.dust * (tier === 'low' ? 0.4 : 0.87));
    if (age >= 1.83) {
      group.visible = false;
      sparks.visible = false;
      return;
    }
    sparks.count = 0;
    for (let i = 0; i < state.sparks * GROUP_SIZE; i++) {
      const p = streaks[i];
      if (!p || age < p.delay) continue;
      const t = age - p.delay;
      const drift = p.lingering;
      const dragRate = drift ? 2.75 : 1.85;
      const drag = Math.exp(-t * dragRate);
      const d = (1 - drag) / dragRate;
      const f = 1 - t / (drift ? 1.65 : p.life);
      const roll = drift ? t * 0.64 * Math.sin(t * 6 + i) : 0;
      const gust = drift ? lighting.wind * 2.7 * t * t : 0;
      const { dirX, dirZ } = VEGETATION_CONFIG.wind;
      const y = drift ? d * p.y + 1.4 * t - 1.35 * t * t : t * (p.y - 11 * t);
      pos.set(d * p.x + roll + dirX * gust, 0.26 + y, d * p.z + dirZ * gust);
      if (f <= 0 || pos.y < floor + 0.04) continue;
      dir.set(drag * p.x, p.y - 22 * t, drag * p.z);
      const { chip } = p;
      const width = p.width * (chip ? 1.8 : drift ? 1.85 : 0.92) * Math.min(1, f * 5);
      scale.set(
        width,
        chip ? width * 1.74 : drift ? width * 1.4 : width + dir.length() * p.length * f,
        width,
      );
      rotation.setFromUnitVectors(axis, dir.normalize());
      sparks.setMatrixAt(sparks.count, mat.compose(pos, rotation, scale));
      if (chip) tint.setRGB(0.14 * f, 0.09 * f, 0.055 * f);
      else {
        const pulse = drift ? 1 + 0.37 * Math.sin(i + 17 * age) : 1;
        const glow = f * pulse * (1 - lighting.rain * (drift ? 0.67 : 0.18));
        tint.setRGB(5.6 * glow, 1.2 * glow * f, 0.088 * glow * f ** 3);
      }
      sparks.setColorAt(sparks.count++, tint);
    }
    sparks.visible = sparks.count > 0;
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }
  return {
    group,
    mark: patch.mesh,
    groundPlane: patch.groundPlane,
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
