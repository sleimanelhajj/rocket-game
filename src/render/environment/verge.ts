import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  type PerspectiveCamera,
} from 'three/webgpu';
import { VegetationView, uploadVegetation } from './vegetation-view';
import { createRng } from '@/core/math';
import type { IslandWorld } from '@/sim/world/island-world';
import { hash01 } from './scatter-placement';
import type { FocusPoint } from './types';

// Crooked blades, leafy stems and radial heads. Every plant is opaque, double-sided geometry.
function tuft(reed: boolean, daisy: boolean, seed: number) {
  const rng = createRng(seed);
  const r = () => rng.next();
  const points: number[] = [],
    colors: number[] = [];
  type P = [number, number, number];
  function tri(a: P, b: P, c: P, tint: number, shade = 1) {
    const color = new Color(tint);
    points.push(...a, ...b, ...c);
    for (const factor of [shade, shade, 1]) colors.push(color.r * factor, color.g * factor, color.b * factor);
  }
  for (let k = 0; k < (reed ? 43 : 29); k++) {
    const a = r() * Math.PI * 2,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const u = r() * (reed ? 0.36 : 0.14),
      h = (reed ? 1.45 : 0.36) * (0.33 + 0.67 * r());
    const w = (reed ? 0.015 : 0.008) * (0.64 + r() * 0.45),
      lean = r() * h * (reed ? 0.58 : 1.1);
    const ox = u * dx,
      oz = u * dz;
    const point = (t: number, edge: number): P => [
      ox + lean * t * t * dx + edge * w * dz,
      t * h,
      oz + lean * t * t * dz - edge * w * dx,
    ];
    const tint = reed ? (r() < 0.19 ? 0xb69656 : 0x838441) : r() < 0.2 ? 0xbbb369 : 0x77943d;
    tri(point(0, -1), point(0, 1), point(0.62, 0.66), tint, 0.22);
    tri(point(0, -1), point(0.62, 0.66), point(0.62, -0.66), tint, 0.43);
    tri(point(0.62, -0.66), point(0.62, 0.66), point(1, 0), tint, 0.8);
  }
  for (let j = 0; j < (reed ? 6 : 5); j++) {
    const x = (r() - 0.5) * 0.22,
      z = (r() - 0.5) * 0.22;
    const h = (reed ? 1.25 : 0.36) * (0.83 + r() * 0.63),
      tx = x + h * (r() - 0.5) * 0.3,
      tz = z + h * (r() - 0.5) * 0.25;
    const w = reed ? 0.0065 : 0.0017,
      stem = reed ? 0xa5945e : 0x718339;
    const sway = (r() - 0.5) * h * 0.26;
    const along = (t: number, s: number): P => [
      x + (tx - x) * t + Math.sin(t * Math.PI) * sway + s * w * (1 - 0.42 * t),
      h * t,
      z + (tz - z) * t + Math.sin(t * Math.PI) * sway * 0.38,
    ];
    for (let k = 0; k < 4; k++) {
      const a = k / 4,
        b = (k + 1) / 4;
      tri(along(a, -1), along(a, 1), along(b, 1), stem, 0.55 + 0.4 * a);
      tri(along(a, -1), along(b, 1), along(b, -1), stem, 0.6 + 0.35 * a);
      if (!reed && k > 0 && k < 3) {
        const leaf = along(a, -1);
        const s = k === 1 ? 1 : -1;
        const alongBlade = (t: number, w: number): P => [
          leaf[0] + s * (0.046 * t + w * 0.002),
          leaf[1] + 0.058 * t - 0.023 * t * t + w * 0.0008,
          leaf[2] + sway * t + w * 0.003,
        ];
        const left = alongBlade(0.47, -1),
          right = alongBlade(0.47, 1);
        tri(leaf, left, right, 0x6e9435, 0.6);
        tri(right, left, alongBlade(1, 0), 0x84a338, 0.86);
      }
    }
    if (reed) {
      for (let k = 0; k < 6; k++) {
        const base = (a: number, e: number): P => [
          tx + 0.017 * Math.cos(a),
          h + 0.14 * e,
          tz + 0.017 * Math.sin(a),
        ];
        tri(base(k, 0), base(k + 1, 0), base(k, 1), 0x5c3a1e);
        tri(base(k + 1, 0), base(k + 1, 1), base(k, 1), 0x694427);
      }
    } else {
      const petals = daisy ? 10 : 7;
      const tint = daisy ? 0xfffbed : 0xf4be20;
      const slope = (r() - 0.5) * 0.94,
        tilt = (r() - 0.5) * 0.88;
      for (let k = 0; k < petals; k++) {
        const a = (k * 2 * Math.PI) / petals;
        const point = (angle: number, length: number): P => [
          tx + Math.cos(angle) * length,
          h + 0.003 + length * (Math.sin(angle) * slope + Math.cos(angle) * tilt),
          tz + Math.sin(angle) * length,
        ];
        const radius = (daisy ? 0.025 : 0.017) * (0.75 + r() * 0.37);
        const halfAngle = 2.8 / petals;
        const l = point(a - halfAngle, radius * 0.8),
          rgt = point(a + halfAngle, radius * 0.8);
        tri([tx, h + 0.002, tz], l, rgt, tint, 0.88);
        tri(l, point(a, radius), rgt, tint, 0.99);
        tri([tx, h + 0.005, tz], point(a, 0.0065), point(a + (2 * Math.PI) / petals, 0.0065), 0xe69816);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function gravel(seed: number, coast: boolean) {
  const geometry = new IcosahedronGeometry(1, coast ? 2 : 1);
  const colors: number[] = [];
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const f = 1 + 0.15 * Math.sin(x * 7 + y * 4 + seed) * Math.cos(z * 6 + seed);
    p.setXYZ(i, x * f, y * f * 0.54, z * f * 0.83);
    const light =
      0.69 +
      0.33 * Math.sin(y * 9 + x * 2 + seed) * Math.cos(z * 6) +
      0.18 * Math.cos(z * 16 + x * 23 + seed);
    const shade = Math.max(0.23, Math.min(1.22, (0.65 + 0.75 * y) * light));
    colors.push(shade * 0.99, shade, shade * 0.96);
    geometry.getAttribute('normal').setXYZ(i, x, y, z);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function bed(coast: boolean) {
  const group = new Group();
  group.name = coast ? 'Reed beds and wet shingle' : 'Meadow verge and loose aggregate';
  const vegetation = new MeshStandardMaterial({ side: DoubleSide, vertexColors: true, roughness: 0.93 });
  const mineral = new MeshStandardMaterial({ roughness: coast ? 0.56 : 0.88, vertexColors: true });
  const sizes = coast ? [1050, 710, 255, 155] : [1320, 950, 470, 285];
  const shapes = [gravel(0, coast), gravel(4, coast), tuft(coast, true, 93), tuft(coast, false, 891)];
  const batches = shapes.map((g, i) => {
    const m = new InstancedMesh(g, i < 2 ? mineral : vegetation, sizes[i]!);
    m.userData.impactKind = i < 2 ? 'rock' : 'grass';
    m.count = 0;
    m.receiveShadow = true;
    m.castShadow = coast;
    group.add(m);
    return m;
  });
  const pose = new Object3D();
  const color = new Color();
  const view = new VegetationView();
  // Keep the deterministic generated bed intact. The four GPU draws only need
  // the prefix visible to this camera, including a guard for the next pan.
  const source = batches.map(() => ({ matrices: new Float32Array(), colors: new Float32Array() }));
  function cull(camera?: PerspectiveCamera) {
    if (!view.update(camera)) return;
    batches.forEach((mesh, i) => {
      if (!mesh.instanceColor) return;
      const { matrices, colors } = source[i]!;
      const out = mesh.instanceMatrix.array;
      const tint = mesh.instanceColor.array;
      mesh.count = 0;
      for (let j = 0; j < colors.length / 3; j++) {
        const k = 16 * j;
        const x = group.position.x + matrices[k + 12]!;
        const y = matrices[k + 13]!;
        const z = group.position.z + matrices[k + 14]!;
        if (!view.visible(x, y, z, i < 2 ? 0.18 : 1.2)) continue;
        for (let a = 0; a < 16; a++) out[16 * mesh.count + a] = matrices[k + a]!;
        for (let a = 0; a < 3; a++) tint[3 * mesh.count + a] = colors[j * 3 + a]!;
        mesh.count++;
      }
      uploadVegetation(mesh);
    });
  }
  function fill(world: IslandWorld, x: number, z: number, radius: number) {
    for (const m of batches) m.count = 0;
    const rng = createRng(3449 + Math.floor(17 * x + z));
    const r = () => rng.next();
    group.position.set(x, 0, z);
    for (let patch = 0; patch < (coast ? 720 : 180); patch++) {
      const a = r() * Math.PI * 2,
        d = coast ? 96 * Math.sqrt(r()) : radius + r() ** 2 * 5;
      const px = Math.cos(a) * d,
        pz = Math.sin(a) * d;
      const plants = r() < (coast ? 0.34 : 0.3);
      const kind = (plants ? 2 : 0) + (r() < 0.63 ? 0 : 1);
      const mesh = batches[kind]!;
      const y = world.groundHeightAt(x + px, z + pz) - world.seaLevel;
      if (coast && (y > (plants ? 0.66 : 0.44) || y < (plants ? -0.17 : -0.26))) continue;
      const spread = coast ? 5 : 1.9;
      const scale = 0.62 + r() * 0.66;
      for (let k = 0; k < (plants ? 14 : 29); k++) {
        if (mesh.count >= mesh.instanceMatrix.count) break;
        const u = px + (r() - 0.5) * spread,
          v = pz + (r() - 0.5) * spread;
        const edge = Math.hypot(u, v) - radius;
        if (!coast && edge < (plants ? 0.02 : -0.54)) continue;
        const h = world.groundHeightAt(x + u, z + v);
        if (coast && h - world.seaLevel < -0.23) continue;
        const s =
          scale * (plants ? 0.68 + r() * 0.45 : coast ? 0.075 + r() ** 3 * 0.72 : 0.009 + r() ** 3 * 0.083);
        const base = !coast && edge < 0 ? world.launchPad.heightM + 0.15 : h;
        pose.position.set(u, base + (plants ? -0.025 : s * 0.11), v);
        pose.rotation.set(0, hash01(Math.floor(u * 100), Math.floor(v * 100), 801) * 6.28, 0);
        pose.scale.set(s, s * (0.64 + 0.62 * r()), s * (0.58 + 0.52 * r()));
        pose.updateMatrix();
        mesh.setMatrixAt(mesh.count, pose.matrix);
        if (plants) color.setRGB(0.94, 1, 0.96).multiplyScalar(0.74 + 0.38 * r());
        else
          color
            .setHex(coast ? 0x908776 : 0xaca08a)
            .multiplyScalar((coast && h - world.seaLevel < 0.12 ? 0.48 : 0.82) * (0.44 + 0.81 * r()));
        mesh.setColorAt(mesh.count++, color);
      }
    }
    batches.forEach((m, i) => {
      uploadVegetation(m);
      if (!coast && m.instanceColor) {
        source[i] = {
          matrices: new Float32Array(m.instanceMatrix.array.slice(0, m.count * 16)),
          colors: new Float32Array(m.instanceColor.array.slice(0, m.count * 3)),
        };
      }
    });
  }
  return {
    group,
    fill,
    cull,
    dispose: () => {
      group.removeFromParent();
      for (const mesh of batches) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
      vegetation.dispose();
      mineral.dispose();
    },
  };
}

/** Never contributes to collisions. Track the coast by world-fixed cells, including on replay. */
export function createVerge(root: Group, radius: number) {
  let current: IslandWorld | undefined;
  let lastX = Infinity,
    lastZ = Infinity;
  let shore: ReturnType<typeof bed> | undefined;
  let pad: ReturnType<typeof bed> | undefined;
  return {
    update(
      world: IslandWorld,
      focus: FocusPoint,
      enabled: boolean,
      camera?: PerspectiveCamera,
      runway = false,
    ) {
      const p = world.launchPad;
      const nearby =
        enabled && !runway && Math.hypot(focus.x - p.x, focus.z - p.z, focus.y - p.heightM) < 270;
      if (pad) pad.group.visible = nearby;
      if (current !== world) {
        current = world;
        lastX = lastZ = Infinity;
        pad?.dispose();
        pad = undefined;
      }
      if (nearby && !pad) {
        pad = bed(false);
        pad.fill(world, p.x, p.z, radius);
        root.add(pad.group);
      }
      if (nearby) pad?.cull(camera);
      const show =
        enabled &&
        focus.y - world.seaLevel < 85 &&
        world.groundHeightAt(focus.x, focus.z) < world.seaLevel + 2.2;
      if (shore) shore.group.visible = show;
      if (!show) return;
      const x = Math.round(focus.x / 65) * 65,
        z = Math.round(focus.z / 65) * 65;
      if (x === lastX && z === lastZ) return;
      lastX = x;
      lastZ = z;
      if (!shore) {
        shore = bed(true);
        root.add(shore.group);
      }
      shore.fill(world, x, z, 0);
    },
    dispose() {
      pad?.dispose();
      shore?.dispose();
    },
  };
}
