/** The final district uses shared Blender library geometry. See island-offensive.md. */
import {
  CanvasTexture,
  CircleGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Scene,
} from 'three/webgpu';
import type { CourseTarget } from '@/config/target-course';

export function fortressPlan() {
  const plan: { model: string; x: number; z: number; size: number; yaw: number }[] = [];
  const add = (model: string, x: number, z: number, size: number, yaw = 0) =>
    plan.push({ model, x, z, size, yaw });
  for (const s of [-1, 1]) {
    // Parallel strips, with the aircraft bays facing the taxiways.
    for (const k of [-1, 1]) {
      add('Hangar', s * 474, k * 260, 0.93, (s * Math.PI) / 2);
      for (let i = 0; i < 5; i++)
        add(k < 0 ? 'JetA' : 'JetB', s * 510, k * 260 + (i - 2) * 32, 1.45, (s * Math.PI) / 2);
      add('Radar', s * 352, k * 546, 2.5);
      add('Barracks', s * 225, k * 505, 1.62);
      for (let i = 0; i < 3; i++) add('Depot', s * (91 + i * 76), k * 624, 1.62);
      for (let i = 0; i < 4; i++) add('Tank', s * (135 + i * 24), k * 373, 2, k > 0 ? 0 : Math.PI);
      add('DefenceBattery', s * 715, k * 292, 2.65);
      add('DefenceSystem', s * 733, k * 153, 3.1);
      add('Tower', s * 262, k * 206, 1.32);
      add('Offices', s * 282, k * 116, 2.13);
      add('Truck', s * 95, k * 301, 1.62, k * 0.12);
    }
    add('Crown', s * 103, -82, 2.05);
    add('Offices', s * 111, 25, 2.34);
    add('Tank', s * 45, 114, 2.5);
    add('Radar', s * 64, 213, 2.3);
    add('Pinnacle', s * 190, -169, 1.23);
    add('Barracks', s * 220, -311, 1.5);
    add('Tower', s * 201, 78, 1.28);
    add('DefenceBattery', s * 87, -757, 2.5);
    add('DefenceSystem', s * 85, 754, 2.7);
    for (let i = 0; i < 3; i++) add('Depot', s * 354, -135 + i * 135, 1.67, Math.PI / 2);
  }
  add('Offices', 0, -145, 3.14);
  add('Radar', 0, -293, 3.42);
  return plan;
}

// An authored visual cue, evaluated from animation progress without steering logic.
export function interceptorPoint(start: Vector3, end: Vector3, progress: number, out = new Vector3()) {
  out.lerpVectors(start, end, progress);
  const lift = Math.sin(Math.PI * progress);
  out.y += lift * 63;
  out.x += lift * 29;
  return out;
}
function apron() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  c.translate(1024, 1024);
  c.scale(1024 / 890, 1024 / 890);
  c.fillStyle = '#686f65';
  c.fillRect(-900, -900, 1800, 1800);
  for (let i = -900; i < 900; i += 45)
    for (let j = -900; j < 900; j += 45) {
      c.fillStyle = 'rgba(217,203,171,' + (0.12 + 0.06 * Math.sin(i * 93 + j * 48)) + ')';
      c.fillRect(i, j, 44, 44);
    }
  function path(points: number[][], loop = false, width = 26) {
    c.beginPath();
    for (const [x, z] of points) c.lineTo(x!, z!);
    if (loop) c.closePath();
    for (const [w, col] of [
      [width + 5, '#b2ad95'],
      [width, '#3b4445'],
      [1.7, '#e2bd6a'],
    ] as const) {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    }
  }
  for (const radius of [820, 399]) {
    path(
      Array.from({ length: 8 }, (_, i) => [
        Math.cos((Math.PI * (i + 0.5)) / 4) * radius,
        Math.sin((Math.PI * (i + 0.5)) / 4) * radius,
      ]),
      true,
    );
  }
  for (const x of [-420, 0, 420])
    path(
      [
        [x, -762],
        [x, 762],
      ],
      false,
      x === 0 ? 40 : 22,
    );
  for (const z of [-420, 0, 420])
    path([
      [-728, z],
      [728, z],
    ]);
  for (const s of [-1, 1]) {
    path([
      [s * 70, -235],
      [s * 159, -235],
      [s * 159, 197],
      [s * 70, 197],
    ]);
    for (const z of [-260, 260]) {
      path([
        [s * 365, z],
        [s * 495, z],
      ]);
      path(
        [
          [s * 364, z],
          [s * 240, z],
          [s * 240, 0],
        ],
        false,
        17,
      );
    }
    c.fillStyle = '#d2cdb7';
    c.font = 'bold 66px sans-serif';
    c.textAlign = 'center';
    c.fillText('V', s * 585, 23);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.flipY = true;
  const floor = new Mesh(
    new CircleGeometry(890, 64).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map, roughness: 0.94 }),
  );
  floor.receiveShadow = true;
  return floor;
}

export function createFortress(scene: Scene, base: CourseTarget | undefined, fleet?: Object3D) {
  const group = new Group();
  group.name = 'Citadel';
  group.visible = false;
  if (base) group.position.set(base.x, base.y + 0.26, base.z);
  scene.add(group);
  let floor: ReturnType<typeof apron> | undefined;
  const lots = fortressPlan();
  const drawn = new Set<string>();
  const batches: InstancedMesh[] = [];
  const destroyed = new Map<InstancedMesh, Float32Array>();
  const pose = new Object3D();
  let ruins = false;
  function build(kit: Group) {
    for (const model of new Set(lots.map((s) => s.model))) {
      if (drawn.has(model)) continue;
      const template = kit.getObjectByName(model);
      if (!(template instanceof Mesh)) continue;
      drawn.add(model);
      const sites = lots.filter((s) => s.model === model);
      const batch = new InstancedMesh(template.geometry, template.material, sites.length);
      batch.name = 'Citadel ' + model;
      sites.forEach((s, i) => {
        pose.position.set(s.x, 0.18, s.z);
        pose.rotation.set(0, s.yaw, 0);
        pose.scale.setScalar(s.size);
        pose.updateMatrix();
        batch.setMatrixAt(i, pose.matrix);
      });
      destroyed.set(batch, batch.instanceMatrix.array.slice() as Float32Array);
      batches.push(batch);
      group.add(batch);
    }
  }
  const chaser = new Group();
  chaser.name = 'Interceptor';
  chaser.visible = false;
  const body = fleet?.getObjectByName('Grad')?.clone();
  if (body) {
    body.scale.setScalar(12);
    // Fleet models and Group.lookAt both face local +Z.
    body.visible = true;
    chaser.add(body);
  }
  const glow = new Sprite(
    new SpriteMaterial({ color: 0xff5520, transparent: true, depthWrite: false, opacity: 0.88 }),
  );
  const tail = new Mesh(new CircleGeometry(1, 10), new MeshBasicMaterial({ color: 0xffe8aa }));
  glow.scale.setScalar(6);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'white');
  g.addColorStop(0.25, '#ffefa8b0');
  g.addColorStop(1, '#f8000000');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  glow.material.map = new CanvasTexture(canvas);
  tail.position.z = -16;
  glow.position.z = -19;
  chaser.add(glow, tail);
  const wake = Array.from({ length: 16 }, (_, i) => {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: glow.material.map,
        color: i < 3 ? 0xffbb6a : 0xfbeacd,
        depthWrite: false,
        transparent: true,
        opacity: 1 - i / 17,
      }),
    );
    sprite.scale.setScalar(6 + i * 1.35);
    scene.add(sprite);
    sprite.visible = false;
    return sprite;
  });
  scene.add(chaser);
  const origin = group.position.clone().add(new Vector3(170, 36, 225));
  let loadedCity = false,
    loadedCourse = false;
  return {
    update(at: Vector3, visible: boolean, cleared: boolean, progress: number, library?: Group, city?: Group) {
      group.visible = visible && !!base && at.distanceToSquared(group.position) < 6500 ** 2;
      if (group.visible) {
        if (!floor) {
          floor = apron();
          group.add(floor);
        }
        const before = batches.length;
        if (library && !loadedCourse) {
          build(library);
          loadedCourse = true;
        }
        if (city && !loadedCity) {
          build(city);
          loadedCity = true;
        }
        if (ruins !== cleared || before !== batches.length) {
          ruins = cleared;
          for (const batch of batches) {
            batch.instanceMatrix.array.set(destroyed.get(batch)!);
            if (ruins)
              for (let i = 0; i < batch.count; i++) {
                batch.getMatrixAt(i, pose.matrix);
                pose.matrix.decompose(pose.position, pose.quaternion, pose.scale);
                pose.scale.y *= 0.035 + 0.033 * (i % 3);
                pose.rotation.y += 0.16 * Math.sin(i * 18);
                pose.updateMatrix();
                batch.setMatrixAt(i, pose.matrix);
              }
            batch.instanceMatrix.needsUpdate = true;
            batch.computeBoundingSphere();
          }
          floor.material.color.setHex(ruins ? 0x54453c : 0xffffff);
        }
      }
      chaser.visible = visible && progress > 0 && progress < 1;
      if (chaser.visible) {
        interceptorPoint(origin, at, progress, chaser.position);
        chaser.lookAt(at);
      }
      for (let i = 0; i < wake.length; i++) {
        const sprite = wake[i]!,
          t = progress - (i + 1) * 0.015;
        sprite.visible = chaser.visible && t > 0;
        if (sprite.visible) interceptorPoint(origin, at, t, sprite.position);
      }
    },
    dispose() {
      group.removeFromParent();
      chaser.removeFromParent();
      for (const b of batches) b.dispose();
      for (const sprite of wake) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
      glow.material.map?.dispose();
      glow.material.dispose();
      tail.geometry.dispose();
      tail.material.dispose();
      floor?.geometry.dispose();
      floor?.material.map?.dispose();
      floor?.material.dispose();
    },
  };
}
