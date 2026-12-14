import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type Scene,
  Vector3,
  type Camera,
  type Material,
  type BufferGeometry,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import type { QualityTier } from '@/config/graphics';

type Pad = { x: number; z: number; heightM: number };
// Compact contact patches under fixed equipment only, never under moving objects.
function grounding() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(128, 128, 20, 128, 128, 126);
    gradient.addColorStop(0, 'rgba(12,17,19,.74)');
    gradient.addColorStop(0.59, 'rgba(12,17,19,.42)');
    gradient.addColorStop(1, 'rgba(12,17,19,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new CanvasTexture(c);
}

// Include both stations and their shadow footprint. The camera rig lives at the scene root.
const toPad = new Vector3();
const forward = new Vector3();
export function padInView(camera: Camera, center: Vector3) {
  return toPad.subVectors(center, camera.position).dot(camera.getWorldDirection(forward)) >= -28;
}

export function apron(scene: Scene) {
  const root = new Group();
  root.name = 'Apron service yard';
  const yard = new Group();
  const map = grounding();
  const shade = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function patch(parent: Group, x: number, z: number, w: number, d: number) {
    const mesh = new Mesh(plane, shade);
    mesh.scale.set(w, 1, d);
    mesh.position.set(x, 0.011, z);
    parent.add(mesh);
  }
  patch(root, 0, 0, 4.9, 7.3);
  for (const side of [-1, 1]) for (const z of [0.9, 1.85]) patch(root, side * 1.33, z, 0.82, 1.36);
  root.add(yard);
  scene.add(root);
  const resources = new Set<Material | BufferGeometry>([plane, shade]);
  let disposed = false,
    loaded = false;
  async function load() {
    loaded = true;
    try {
      const { scene: model } = await new GLTFLoader().loadAsync(
        import.meta.env.BASE_URL + 'assets/models/range-apron.glb',
      );
      model.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.castShadow = o.receiveShadow = true;
        resources.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) resources.add(m);
      });
      if (disposed) {
        release();
        return;
      }
      for (const [x, z, yaw] of [
        [-11, -6, -1.04],
        [14, 1, 1.66],
      ] as const) {
        const station = new Group();
        station.position.set(x, 0, z);
        station.rotation.y = yaw;
        station.add(model.clone());
        patch(station, 0, 0, 10, 1.6);
        patch(station, 0, -1.05, 5.8, 1.98);
        yard.add(station);
      }
    } catch (e) {
      if (!disposed) console.warn('Optional apron art unavailable', e);
    }
  }
  function release() {
    for (const resource of resources) resource.dispose();
    resources.clear();
  }
  return {
    place(pad: Pad) {
      root.position.set(pad.x, pad.heightM + ENVIRONMENT_CONFIG.launchPad.markerLiftM, pad.z);
    },
    update(camera: Camera, tier: QualityTier, active = true) {
      const inView = active && padInView(camera, root.position);
      root.visible = inView && camera.position.distanceToSquared(root.position) < 260 ** 2;
      yard.visible = tier !== 'low' && root.visible;
      if (yard.visible && !loaded) void load();
      return inView;
    },
    dispose() {
      disposed = true;
      root.removeFromParent();
      release();
      map.dispose();
    },
  };
}
