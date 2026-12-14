import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type Material,
  type Texture,
} from 'three/webgpu';
import { loadModel } from './packed-model';
import { tyreSpray } from './tyre-spray';
import type { EffectsLevel } from '@/config/graphics';
import { circuit, type HighlandRun } from '@/game/highland';
import type { SandboxWorld } from '@/sim/world';
import { roadGeometry, roadTexture } from './road-surface';

const rootUrl = import.meta.env.BASE_URL + 'assets/models/ridge-4x4.glb';
function asphalt(world: SandboxWorld) {
  const ground = world.groundHeightAt;
  const rows = [
    ...circuit.samples.slice(circuit.returnIndex),
    { ...circuit.samples[0]!, distance: circuit.length },
  ].map(({ x, z, heading, distance }) => {
    const yaw = Math.PI - heading;
    const dx = 8 * Math.cos(yaw),
      dz = -8 * Math.sin(yaw);
    return {
      x,
      z,
      distance,
      yaw,
      halfWidth: 8,
      pitch: 0,
      y: ground(x, z),
      leftY: ground(x - dx, z - dz),
      rightY: ground(x + dx, z + dz),
    };
  });
  const geometry = roadGeometry(
    { x: 0, y: 0, z: 0 },
    {
      rows,
      length: circuit.length,
      terrain: { cellSizeM: world.heightfield.cellSizeM, groundHeightAt: ground },
    },
  );
  const road = new Mesh(geometry, new MeshStandardMaterial({ map: roadTexture(), roughness: 0.9 }));
  road.receiveShadow = true;
  road.position.y = 0.15;
  return road;
}

function contact() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(10,8,6,.87)');
  grad.addColorStop(0.57, 'rgba(14,12,10,.56)');
  grad.addColorStop(1, 'rgba(10,8,6,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new Mesh(
    new PlaneGeometry(3.65, 6.55),
    new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  return shadow;
}

function createMarkers(group: Group, ground: SandboxWorld['groundHeightAt']) {
  const points = circuit.samples.filter((p, i) => i > 0 && i % 5 === 0);
  const posts = new InstancedMesh(
    new BoxGeometry(0.16, 1.2, 0.16),
    new MeshStandardMaterial(),
    points.length * 2,
  );
  const stripes = new InstancedMesh(
    new BoxGeometry(0.18, 0.22, 0.18),
    new MeshBasicMaterial({ color: 0xffad28 }),
    points.length * 2,
  );
  const marker = new Matrix4();
  let j = 0;
  for (const p of points)
    for (const side of [-1, 1]) {
      const x = p.x + side * 8.6 * Math.cos(p.heading),
        z = p.z + side * 8.6 * Math.sin(p.heading),
        y = ground(x, z);
      posts.setMatrixAt(j, marker.makeTranslation(x, y + 0.59, z));
      stripes.setMatrixAt(j++, marker.makeTranslation(x, y + 1, z));
    }
  const gates = new InstancedMesh(
    new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ toneMapped: false }),
    circuit.gates.length * 3,
  );
  group.add(gates, posts, stripes);
  circuit.gates.forEach((p, i) => {
    const y = ground(p.x, p.z);
    for (let k = 0; k < 3; k++) {
      const side = k - 1;
      const h = side ? 9 : 0.45,
        w = side ? 0.5 : 18;
      marker.makeRotationY(-p.heading).scale(new Vector3(w, h, 0.55));
      marker.setPosition(
        p.x + side * 8.85 * Math.cos(p.heading),
        y + (side ? 3 : 7.5),
        p.z + side * 8.85 * Math.sin(p.heading),
      );
      gates.setMatrixAt(3 * i + k, marker);
    }
  });
  let current = -1;
  return (passed: number) => {
    if (current === passed) return;
    current = passed;
    for (let i = 0; i < circuit.gates.length; i++) {
      const colour = new Color(i === current ? 0xffb116 : i < current ? 0x64efbb : 0xa4b6ba);
      for (let k = 0; k < 3; k++) gates.setColorAt(i * 3 + k, colour);
    }
    if (gates.instanceColor) gates.instanceColor.needsUpdate = true;
  };
}

export async function createHighlandView(scene: Scene, world: SandboxWorld, level: EffectsLevel) {
  const ground = world.groundHeightAt;
  const wagon = (await loadModel(rootUrl)).scene;
  const wheels = ['FrontL', 'FrontR', 'RearL', 'RearR'].map((name) => wagon.getObjectByName(name));
  wagon.traverse((n) => {
    if (n instanceof Mesh) n.castShadow = n.receiveShadow = true;
  });
  wagon.rotation.y = Math.PI;
  const root = new Group(),
    car = new Group();
  const road = asphalt(world);
  const spray = tyreSpray(level);
  root.add(spray.mesh);
  const markers = createMarkers(root, ground);
  const lights = new MeshBasicMaterial({ color: new Color(1, 0.035, 0.008), toneMapped: false });
  for (const x of [-0.795, 0.795]) {
    const lamp = new Mesh(new BoxGeometry(0.168, 0.074, 0.03), lights);
    lamp.position.set(x, 0.94, 2.265);
    car.add(lamp);
  }
  car.add(wagon, contact());
  root.add(road, car);
  scene.add(root);
  const eye = new Vector3(),
    aim = new Vector3();
  let heading = 0,
    previousTime = -1;
  function draw(run: HighlandRun, camera: PerspectiveCamera, dt: number, braking: boolean, rain: number) {
    const { x, z } = run,
      h = run.heading,
      dx = Math.sin(h),
      dz = -Math.cos(h);
    const front = ground(x + dx * 1.43, z + dz * 1.43),
      rear = ground(x - dx * 1.43, z - dz * 1.43);
    const left = ground(x + dz, z - dx),
      right = ground(x - dz, z + dx);
    const clear = run.road ? 0.157 : 0.012;
    car.position.set(x, Math.max((front + rear) * 0.5, ground(x, z)) + clear, z);
    car.rotation.set(
      Math.atan((front - rear) / 2.86),
      -h,
      Math.atan((right - left) / 2) + run.steer * run.speed * 0.00175,
      'YXZ',
    );
    wheels.forEach((w, i) => {
      if (w) w.rotation.set(run.roll, i < 2 ? -run.steer * 0.46 : 0, 0, 'YXZ');
    });
    lights.color.setRGB(braking ? 4 : 0.64, 0.021, 0.006);
    road.material.roughness = 0.88 - 0.59 * rain;
    markers(run.passed);
    const cut = previousTime < 0 || run.time < previousTime || run.time - previousTime > 1;
    previousTime = run.time;
    spray.update(run, car.position.y, dt, rain, braking, cut);
    heading += Math.atan2(Math.sin(h - heading), Math.cos(h - heading)) * (cut ? 1 : 1 - Math.exp(-dt * 8));
    const back = (camera.aspect < 0.85 ? 10 : 7.6) + Math.abs(run.speed) * 0.055;
    const ex = x - Math.sin(heading) * back,
      ez = z + Math.cos(heading) * back;
    eye.set(ex, Math.max(ground(ex, ez) + 2.45, car.position.y + 3.45 + (rear - front) * 1.55), ez);
    camera.position.lerp(eye, cut ? 1 : 1 - Math.exp(-dt * 16));
    camera.lookAt(aim.set(x + dx * 5, car.position.y + 1.05 + (front - rear) * 1.35, z + dz * 5));
    const fov = 57 + Math.abs(run.speed) * 0.27;
    if (Math.abs(fov - camera.fov) > 0.1) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    return car.position;
  }
  return {
    draw,
    dispose() {
      root.removeFromParent();
      spray.mesh.removeFromParent();
      spray.dispose();
      const resources = new Set<{ dispose(): void }>();
      root.traverse((n) => {
        if (!(n instanceof Mesh)) return;
        if (n instanceof InstancedMesh) resources.add(n);
        resources.add(n.geometry);
        for (const m of (Array.isArray(n.material) ? n.material : [n.material]) as (Material & {
          map?: Texture;
        })[]) {
          resources.add(m);
          if (m.map) resources.add(m.map);
        }
      });
      resources.forEach((o) => o.dispose());
    },
  };
}
