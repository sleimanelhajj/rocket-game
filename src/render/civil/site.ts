import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three/webgpu';

type Point = readonly [number, number, number];
type Part = { at: Point; size: Point; angle?: number; from?: Point; color?: number };

const GROUND_RADIUS_M = 2100;
const APRON_WIDTH_M = 30;
const APRON_DEPTH_M = 23;
const DECK_HEIGHT_M = 3;
const UP = new Vector3(0, 1, 0);

function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function noise(x: number, z: number, period?: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const u = x - ix,
    v = z - iz;
  const sx = u * u * (3 - 2 * u),
    sz = v * v * (3 - 2 * v);
  const hash = (a: number, b: number) => {
    if (period) {
      a = ((a % period) + period) % period;
      b = ((b % period) + period) % period;
    }
    let bits = Math.imul(a ^ 7313, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35);
    bits = Math.imul(bits ^ (bits >>> 16), 0x27d4eb2d);
    return (bits >>> 0) / 4294967296;
  };
  const lo = hash(ix, iz) * (1 - sx) + hash(ix + 1, iz) * sx;
  const hi = hash(ix, iz + 1) * (1 - sx) + hash(ix + 1, iz + 1) * sx;
  return lo * (1 - sz) + hi * sz;
}

function gritTexture(rgb: Point, strength: number, broadStains = 0.7) {
  const side = 256;
  const pixel = new Uint8Array(side * side * 4);
  const random = randomGenerator(993);
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      const stain = noise(x / 64, z / 64, 4) - 0.5;
      const grains = noise(x / 8, z / 8, 32) - 0.5;
      const grit = random() - 0.5;
      const tone = (stain * broadStains + grains * 0.52 + grit * 0.8) * strength;
      const offset = 4 * (z * side + x);
      pixel.set([rgb[0] + tone, rgb[1] + tone, rgb[2] + tone, 255], offset);
    }
  }
  const texture = new DataTexture(pixel, side, side);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function gradeAt(x: number, z: number): number {
  const offsetM = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 27);
  const blend = Math.min(1, offsetM / 46);
  const undulation = noise(x / 37, z / 37) * 1.7 + noise(x / 121, z / 121) * 2.6;
  const clearing = Math.min(1, Math.max(0, (Math.hypot(x - 104, z + 82) - 17) / 26));
  return blend * (undulation - 2.8) * clearing;
}

function ground() {
  const rings = 61,
    spokes = 144;
  const position = [0, 0, 0],
    uv = [0, 0],
    color = [0.85, 0.83, 0.77, 1];
  const indices: number[] = [];
  const soil = new Color();
  for (let ring = 1; ring <= rings; ring++) {
    const radiusM = GROUND_RADIUS_M * (ring / rings) ** 2.8;
    for (let i = 0; i < spokes; i++) {
      const angle = (i / spokes) * Math.PI * 2;
      const x = Math.cos(angle) * radiusM,
        z = Math.sin(angle) * radiusM;
      position.push(x, gradeAt(x, z), z);
      uv.push(x / 11, z / 11);
      const drainage = noise(x / 29 + noise(x / 49, z / 55), z / 17);
      const tone = drainage * 0.26 + noise(x / 8, z / 8) * 0.17 + noise(x / 3.8, z / 4.7) * 0.09;
      soil.setRGB(0.62 + tone, 0.59 + tone, 0.54 + 1.03 * tone);
      color.push(soil.r, soil.g, soil.b, Math.min(1, Math.max(0, (1780 - radiusM) / 1180)));
      const inner = 1 + (ring - 2) * spokes;
      const outer = inner + spokes;
      const next = (i + 1) % spokes;
      if (ring === 1) indices.push(0, outer + next, outer + i);
      else indices.push(inner + i, inner + next, outer + i, outer + i, inner + next, outer + next);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    transparent: true,
    map: gritTexture([190, 157, 119], 41, 0.12),
    roughness: 1,
    vertexColors: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Desert ground';
  mesh.renderOrder = -5;
  mesh.receiveShadow = true;
  return mesh;
}

function box(at: Point, size: Point, color?: number, angle?: number): Part {
  return { at, size, color, angle };
}

function bar(from: Point, to: Point, width: number, depth = width): Part {
  return { at: to, from, size: [width, 1, depth] };
}

function batch(
  group: Group,
  name: string,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  parts: Part[],
  castShadow = true,
) {
  const mesh = new InstancedMesh(geometry, material, parts.length);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  const transform = new Object3D(),
    from = new Vector3(),
    to = new Vector3(),
    direction = new Vector3();
  const tint = new Color();
  for (const [index, part] of parts.entries()) {
    transform.position.fromArray(part.at);
    transform.scale.fromArray(part.size);
    transform.rotation.set(0, part.angle ?? 0, 0);
    if (part.from) {
      from.fromArray(part.from);
      to.copy(transform.position);
      direction.subVectors(to, from);
      transform.scale.y = direction.length();
      transform.quaternion.setFromUnitVectors(UP, direction.normalize());
      transform.position.add(from).multiplyScalar(0.5);
    }
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, tint.setHex(part.color ?? 0xffffff));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

function pad(group: Group, unitBox: BoxGeometry, steel: MeshStandardMaterial, paint: MeshStandardMaterial) {
  const concrete = new MeshStandardMaterial({ map: gritTexture([157, 151, 137], 34), roughness: 0.94 });
  concrete.map?.repeat.set(5, 4);
  const apron = new Mesh(new BoxGeometry(APRON_WIDTH_M, 0.2, APRON_DEPTH_M), concrete);
  apron.name = 'Concrete apron';
  apron.position.y = 0.02;
  apron.receiveShadow = true;
  group.add(apron);
  const deck = new Mesh(new BoxGeometry(8.9, 0.29, 7.4), steel);
  deck.name = 'Launch deck';
  deck.position.y = DECK_HEIGHT_M - 0.145;
  deck.castShadow = deck.receiveShadow = true;
  group.add(deck);

  const supports: Part[] = [],
    footings: Part[] = [],
    details: Part[] = [];
  for (const x of [-4.0, 4.0]) {
    supports.push(box([x, 2.6, 0], [0.34, 0.27, 7.7]));
    supports.push(bar([x, 0.36, -3.12], [x, 2.63, 3.12], 0.22));
    supports.push(bar([x, 0.36, 3.12], [x, 2.63, -3.12], 0.22));
    for (const z of [-3.12, 3.12]) {
      footings.push(box([x, 0.26, z], [1.09, 0.31, 1.01]));
      supports.push(box([x, 1.5, z], [0.23, 2.32, 0.21]));
      supports.push(box([x - 0.18, 1.5, z], [0.067, 2.32, 0.37]));
      supports.push(box([x + 0.18, 1.5, z], [0.067, 2.32, 0.37]));
      supports.push(box([x, 0.44, z], [0.64, 0.1, 0.55]));
    }
  }
  for (const z of [-3.45, -1.72, 0, 1.72, 3.45]) supports.push(box([0, 2.56, z], [8.6, 0.28, 0.27]));
  for (const x of [-7.5, 0, 7.5]) details.push(box([x, 0.121, 0], [0.035, 0.004, 22.8], 0x78736a));
  for (const z of [-5.7, 0, 5.7]) details.push(box([0, 0.123, z], [29.8, 0.005, 0.035], 0x77736b));
  for (const x of [-12.1, 12.1]) details.push(box([x, 0.127, 6.1], [0.12, 0.009, 8.7], 0xa7984d));
  for (const x of [-4.32, 4.32]) details.push(box([x, 2.88, 3.716], [0.21, 0.11, 0.035], 0xb19a47));
  const stairRails: Part[] = [];
  for (let tread = 0; tread < 15; tread++) {
    supports.push(box([4.58 + tread * 0.269, 2.94 - tread * 0.187, -1.7], [0.32, 0.085, 1.06]));
  }
  for (const z of [-2.24, -1.16]) {
    supports.push(bar([4.39, 2.77, z], [8.57, 0.17, z], 0.11, 0.16));
    stairRails.push({ ...bar([4.43, 3.91, z], [8.56, 1.25, z], 0.052), color: 0xaa9554 });
    for (let post = 0; post <= 4; post++) {
      stairRails.push(box([4.46 + post * 1.015, 3.43 - post * 0.652, z], [0.055, 0.94, 0.055], 0xaa9554));
    }
  }
  batch(group, 'Stair rails', unitBox, paint, stairRails);
  batch(group, 'Pad support steel', unitBox, steel, supports);
  batch(group, 'Concrete footings', unitBox, concrete, footings);
  batch(group, 'Pad joints and markings', unitBox, paint, details, false);
}

function serviceRoad() {
  const steps = 56,
    position: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = 14.7 + t * 330,
      z = 4.5 - t * 200 + Math.sin(t * 5) * 13;
    for (const side of [-3.35, 3.35]) {
      const edgeX = x + side * 0.45,
        edgeZ = z + side;
      position.push(edgeX, gradeAt(edgeX, edgeZ) + 0.026, edgeZ);
      uv.push((side + 3.35) / 6.7, t * 32);
    }
    const at = i * 2;
    if (i) indices.push(at - 2, at - 1, at, at, at - 1, at + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      map: gritTexture([115, 110, 101], 29),
      roughness: 0.98,
    }),
  );
  mesh.name = 'Service road';
  mesh.receiveShadow = true;
  return mesh;
}

function serviceArea(
  group: Group,
  unitBox: BoxGeometry,
  steel: MeshStandardMaterial,
  paint: MeshStandardMaterial,
) {
  const structures: Part[] = [];
  const metalwork: Part[] = [];
  const tanks: Part[] = [];
  for (const [x, z, width, height, depth] of [
    [16.6, -10.2, 6.5, 2.8, 3.9],
    [34, -17, 8.8, 3.7, 5.6],
  ] as const) {
    const y = gradeAt(x, z);
    structures.push(box([x, y + height / 2, z], [width, height, depth], 0xa19d92));
    structures.push(box([x, y + height + 0.08, z], [width + 0.35, 0.19, depth + 0.42], 0x696a67));
    structures.push(box([x - width * 0.27, y + 1.04, z + depth / 2 + 0.035], [0.93, 2.08, 0.07], 0x606968));
    structures.push(box([x + width * 0.19, y + 0.95, z + depth / 2 + 0.051], [1.7, 1.9, 0.09], 0x797b73));
    structures.push(box([x - 0.83, y + height + 0.41, z - 0.31], [1.16, 0.52, 0.87], 0x777c7b));
    for (let step = 0.12; step < width; step += 0.18) {
      structures.push(
        box([x - width / 2 + step, y + height * 0.51, z + depth / 2], [0.036, height * 0.95, 0.05], 0x89847a),
      );
    }
  }
  for (const x of [13.7, 14.6, 15.5]) {
    structures.push(box([x, 0.72, -4.3], [0.78, 1.15, 0.55], 0x8e978e));
    structures.push(box([x, 1.32, -4.3], [0.87, 0.07, 0.63], 0x686d64));
    structures.push(box([x + 0.19, 0.76, -4.005], [0.08, 0.032, 0.036], 0x282b27));
    tanks.push(box([x, 0.47, -1.95], [0.1, 0.94, 0.1], 0xb39e4a));
  }
  for (const x of [24.9, 26.3, 27.7]) {
    tanks.push(box([x, 1.21, -10.1], [1.02, 2.35, 1.02], 0xc3c0b5));
    tanks.push(box([x, 1.97, -10.1], [1.05, 0.12, 1.05], 0x666961));
    tanks.push(box([x, 2.43, -10.1], [0.37, 0.14, 0.37], 0x74776d));
  }
  for (const [x, z, height, foot] of [
    [13.9, -12.4, 7.8, 0.5],
    [42, -27, 10.7, 0.77],
  ] as const) {
    const y = gradeAt(x, z);
    for (const offset of [-foot, foot]) {
      metalwork.push(bar([x + offset, y, z], [x + offset * 0.6, y + height, z], 0.09));
      for (let tier = 0; tier < 5; tier++) {
        metalwork.push(
          bar(
            [x + offset * 0.75, y + (tier * height) / 5, z],
            [x - offset * 0.75, y + ((tier + 1) * height) / 5, z],
            0.045,
          ),
        );
      }
    }
    metalwork.push(box([x, y + height, z], [2.35, 0.12, 0.13]));
    for (const offset of [-0.95, 0.95])
      structures.push(box([x + offset, y + height - 0.1, z + 0.13], [0.35, 0.31, 0.22], 0x96968b));
  }
  batch(group, 'Service buildings and utility cases', unitBox, paint, structures);
  batch(group, 'Light masts', unitBox, steel, metalwork);
  batch(group, 'Vessels and bollards', new CylinderGeometry(0.5, 0.5, 1, 12), paint, tanks);
}

function shrubGeometry() {
  const random = randomGenerator(31),
    position: number[] = [],
    indices: number[] = [];
  for (let stem = 0; stem < 23; stem++) {
    const angle = random() * Math.PI * 2;
    const reach = 0.2 + random() * 0.45,
      height = 0.16 + random() * 0.39;
    const x = Math.cos(angle),
      z = Math.sin(angle);
    const width = 0.017 + random() * 0.025,
      at = position.length / 3;
    position.push(
      x * 0.09 - z * width,
      0,
      z * 0.09 + x * width,
      x * 0.09 + z * width,
      0,
      z * 0.09 - x * width,
      x * reach * 0.66 + z * width * 0.72,
      height * 0.73,
      z * reach * 0.66 - x * width * 0.72,
      x * reach * 0.66 - z * width * 0.72,
      height * 0.73,
      z * reach * 0.66 + x * width * 0.72,
      x * reach,
      height,
      z * reach,
    );
    indices.push(at, at + 1, at + 2, at, at + 2, at + 3, at + 2, at + 4, at + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function scatter(group: Group) {
  const random = randomGenerator(7281);
  const plants: Part[] = [],
    nearPlants: Part[] = [],
    stones: Part[] = [];
  const greens = [0x92906b, 0x8e8765, 0xa39c77, 0x777e62, 0xa39b72];
  const stoneColors = [0xb2a28b, 0xa9967d, 0xccb599, 0x9c8b74];
  for (let i = 0; i < 3800; i++) {
    const distance = (i < 2000 ? 78 : 310) * Math.sqrt(random());
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * distance,
      z = Math.sin(angle) * distance;
    if (Math.hypot(x - 104, z + 82) < 3.5) continue;
    if (Math.abs(x) < 15.7 && Math.abs(z) < 12.3) continue;
    if (x > 10 && x < 43 && z > -22 && z < 10) continue;
    const roadT = (x - 14.7) / 330;
    if (roadT > 0 && roadT < 1 && Math.abs(z - (4.5 - 200 * roadT + Math.sin(roadT * 5) * 13)) < 4.3)
      continue;
    const y = gradeAt(x, z);
    const density = noise(x / 16, z / 16);
    const scale = 0.24 + random() * 1.12;
    const turn = random() * Math.PI;
    if (random() < density) {
      const patch = distance < 43 ? nearPlants : plants;
      patch.push(
        box(
          [x, y - 0.018, z],
          [scale, scale * (0.54 + random() * 0.48), scale],
          greens[Math.floor(random() * greens.length)],
          turn,
        ),
      );
    } else if (distance < 105) {
      const rock = (0.05 + random() ** 2 * 0.24) * scale;
      stones.push(
        box(
          [x, y + rock * 0.18, z],
          [rock, rock * 0.43, rock * 0.71],
          stoneColors[Math.floor(random() * stoneColors.length)],
          turn,
        ),
      );
    }
  }
  const shrubs = shrubGeometry();
  const shrubMaterial = new MeshStandardMaterial({ side: DoubleSide, roughness: 1 });
  batch(group, 'Desert scrub', shrubs, shrubMaterial, plants, false);
  batch(group, 'Foreground desert scrub', shrubs, shrubMaterial, nearPlants);
  batch(
    group,
    'Desert stones',
    new DodecahedronGeometry(0.5),
    new MeshStandardMaterial({ roughness: 0.99 }),
    stones,
    false,
  );
}

export function createCivilSite(): Group {
  const group = new Group();
  group.name = 'West Texas Launch Site';
  const unitBox = new BoxGeometry();
  const steel = new MeshStandardMaterial({ color: 0x444c52, metalness: 0.35, roughness: 0.7 });
  const paint = new MeshStandardMaterial({ roughness: 0.82 });
  group.add(ground(), serviceRoad());
  pad(group, unitBox, steel, paint);
  serviceArea(group, unitBox, steel, paint);
  scatter(group);
  return group;
}
