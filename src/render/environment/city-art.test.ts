// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Mesh, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const buildings = {
  Crown: [32, 124, 26],
  Pinnacle: [30, 180, 28],
  Tower: [26, 72, 26],
  Offices: [32, 38, 24],
  Apartments: [32, 23, 22],
  Shops: [28, 11, 20],
  Depot: [38, 12, 28],
};
const sizes = {
  ...buildings,
  ...Object.fromEntries(Object.entries(buildings).map(([name, size]) => [name + 'Far', size])),
  ParkedCar: [1.9, 1.5, 4.4],
  StreetLight: [0.4, 6, 1.5],
  Pedestrian: [0.55, 1.75, 0.55],
};
const meshes = new Map<string, Mesh>();
beforeAll(async () => {
  const bytes = readFileSync('public/assets/models/city.glb');
  expect(bytes.length).toBeLessThan(5_000_000);
  const { scene, parser } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  expect(parser.json.images).toBeUndefined();
  expect(scene.children.map((child) => child.name).sort()).toEqual(Object.keys(sizes).sort());
  for (const child of scene.children) {
    if (!(child instanceof Mesh)) throw Error(child.name);
    meshes.set(child.name, child);
  }
});

it.each(Object.entries(sizes))(
  '%s has a centred metric footprint and a single vertex-coloured draw',
  (name, size) => {
    const mesh = meshes.get(name)!;
    expect(mesh.children).toHaveLength(0);
    expect(mesh.matrix.equals(new Matrix4())).toBe(true);
    expect(Array.isArray(mesh.material)).toBe(false);
    expect(mesh.material).toBe(meshes.get('Tower')!.material);
    const position = mesh.geometry.getAttribute('position');
    const color = mesh.geometry.getAttribute('color');
    expect(color.count).toBe(position.count);
    expect(new Set(color.array).size).toBeGreaterThan(5);
    const bounds = new Box3().setFromObject(mesh);
    expect(bounds.min.y).toBeCloseTo(0, 3);
    const centre = bounds.getCenter(new Vector3());
    expect(centre.x).toBeCloseTo(0, 3);
    expect(centre.z).toBeCloseTo(0, 3);
    bounds
      .getSize(new Vector3())
      .toArray()
      .forEach((value, i) => expect(value).toBeCloseTo(size[i]!, 3));
  },
);

it.each(Object.keys(buildings))('%s drops most triangles at distance', (name) => {
  const triangles = (key: string) => meshes.get(key)!.geometry.index!.count / 3;
  expect(triangles(name + 'Far')).toBeLessThan(triangles(name) / 3);
});
