import {
  DataTexture,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  Vector3,
  type Object3D,
  type Scene,
} from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';

const SIDE = 384;
export const REFLECTION_WIDTH = ENVIRONMENT_CONFIG.launchPad.markerRadiusM * 2;
const SCALE = SIDE / REFLECTION_WIDTH;
const HALF = SIDE / 2;

interface SurfacePoint {
  x: number;
  y: number;
  z: number;
  tint: number;
}

/** Keep just a sparse point cloud from the two fixed stations. The same locations,
 * colours and barriers apply in every world. Ignore the contact-shadow planes. */
function yardSamples(yard: Object3D) {
  const cells = new Map<number, SurfacePoint>();
  const transform = new Matrix4();
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    p = new Vector3();
  yard.updateWorldMatrix(true, true);
  const toYard = yard.matrixWorld.clone().invert();
  yard.traverse((o) => {
    if (!(o instanceof Mesh) || !o.castShadow || !o.material.color) return;
    const { r, g, b: blue } = o.material.color;
    const tint =
      (0xff000000 | (Math.round(220 * blue) << 16) | (Math.round(220 * g) << 8) | Math.round(220 * r)) >>> 0;
    const positions = o.geometry.getAttribute('position');
    const index = o.geometry.index;
    const count = index ? index.count : positions.count;
    transform.multiplyMatrices(toYard, o.matrixWorld);
    const vertex = (target: Vector3, i: number) =>
      target.fromBufferAttribute(positions, index ? index.getX(i) : i).applyMatrix4(transform);
    for (let i = 0; i < count; i += 3) {
      vertex(a, i);
      vertex(b, i + 1);
      vertex(c, i + 2);
      const n = Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) * 9);
      for (let j = 0; j <= n; j++) {
        for (let k = 0; k <= n - j; k++) {
          const u = n ? j / n : 0;
          const v = n ? k / n : 0;
          p.copy(a)
            .multiplyScalar(1 - u - v)
            .addScaledVector(b, u)
            .addScaledVector(c, v);
          if (p.y < 0.05) continue;
          const key = Math.round(p.x * 10) + 512 * (Math.round(p.z * 10) + 512 * Math.round(p.y * 10));
          if (!cells.has(key)) cells.set(key, { x: p.x, y: p.y, z: p.z, tint });
        }
      }
    }
  });
  return [...cells.values()].sort((a, b) => b.y - a.y);
}

/** Project static scenery onto the slab from a mirrored eye. Only translation
 * changes the solution. Rotation, time, rain animation and flashes are free. */
export function createLocalReflection(scene: Scene) {
  const pixels = new Uint32Array(SIDE * SIDE);
  const map = new DataTexture(new Uint8Array(pixels.buffer), SIDE, SIDE);
  map.name = 'apron-local-reflection';
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const eye = new Vector3(Infinity, Infinity, Infinity);
  let samples: SurfacePoint[] | undefined;
  let yard: Object3D | undefined;
  let scatter: Object3D | undefined;
  let trees = 0;
  let last = -Infinity;
  const local = new Vector3();
  function update(camera: Vector3) {
    yard ??= scene.children.find((child) => child.name === 'Apron service yard');
    if (!yard?.visible) return;
    local.subVectors(camera, yard.position);
    if (local.y <= 0 || local.lengthSq() > 75 ** 2) return;
    if (!samples) {
      const source = yardSamples(yard);
      if (!source.length) return;
      samples = source;
    }
    scatter ??= scene.getObjectByName('scatter');
    const count = scatter?.children.length ?? 0;
    if (count === trees && eye.distanceToSquared(local) < 0.15 ** 2) return;
    const now = performance.now();
    if (now - last < 86 && eye.distanceToSquared(local) < 1) return;
    eye.copy(local);
    last = now;
    trees = count;
    pixels.fill(0);
    // The nearest stands are represented by tapered crowns. Their centres and
    // bounds come from the rendered vegetation, including its per-tree scales.
    if (scatter) {
      for (const m of scatter.children) {
        if (!(m instanceof InstancedMesh) || !m.visible || !m.count) continue;
        const box = m.geometry.boundingBox;
        if (!box || box.max.y < 4 || box.max.x - box.min.x < 1.8) continue;
        const matrices = m.instanceMatrix.array;
        for (let j = 0; j < m.count * 16; j += 16) {
          const x = matrices[j + 12]! - yard.position.x;
          const z = matrices[j + 14]! - yard.position.z;
          if (x * x + z * z > 155 ** 2) continue;
          const y = matrices[j + 13]! - yard.position.y;
          const h = matrices[j + 5]! * box.max.y;
          for (let k = 3; k <= 10; k++) {
            const height = y + (k * h) / 10;
            if (height <= 0) continue;
            const t = eye.y / (eye.y + height);
            const px = Math.round(HALF + SCALE * (eye.x + (x - eye.x) * t));
            const pz = Math.round(HALF + SCALE * (eye.z + (z - eye.z) * t));
            const r = Math.ceil(SCALE * t * h * (0.19 - Math.abs(k - 6) * 0.028));
            if (px < r || px >= SIDE - r || pz < r || pz >= SIDE - r) continue;
            for (let v = -r; v <= r; v++) {
              const i = px + SIDE * (pz + v);
              const w = Math.floor(Math.sqrt(r * r - v * v));
              pixels.fill(0xb825361a, i - w, i + w + 1);
            }
          }
        }
      }
    }
    for (const point of samples) {
      const t = eye.y / (eye.y + point.y);
      const x = Math.floor(HALF + SCALE * (eye.x + (point.x - eye.x) * t));
      const z = Math.floor(HALF + SCALE * (eye.z + (point.z - eye.z) * t));
      if (x < 0 || x >= SIDE - 1 || z < 0 || z >= SIDE - 1) continue;
      const i = x + z * SIDE;
      pixels[i] = pixels[i + 1] = pixels[i + SIDE] = pixels[i + SIDE + 1] = point.tint;
    }
    map.needsUpdate = true;
  }
  return { map, update };
}
