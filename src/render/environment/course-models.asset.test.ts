import { readFileSync } from 'node:fs';
import { Box3, Group, Mesh, Raycaster, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Blender export contract in docs/specs/course-art.md. Each root is placed by the game.
const size = {
  Tank: [5, 3.5, 13.5],
  Radar: [18, 19, 16],
  Barracks: [94, 12, 72],
  Hangar: [570, 26, 170],
  RunwayExtension: [1100, 0.1, 170],
  Maintenance: [78, 24, 48],
  JetA: [15, 6, 22],
  JetB: [15, 6, 22],
  DefenceSystem: [16, 10, 16],
  DefenceBattery: [30, 9, 26],
  Truck: [3.2, 3.9, 10.8],
} as const;

let scene: Group;
function model(name: string): Mesh {
  const node = scene.getObjectByName(name);
  if (!(node instanceof Mesh)) throw new Error('Missing course mesh ' + name);
  return node;
}

beforeAll(async () => {
  const bytes = readFileSync('public/assets/models/course-01.glb');
  expect(bytes.length).toBeLessThan(5_000_000);
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene = asset.scene;
  scene.updateMatrixWorld();
});

it('exports exactly one draw per landmark using one shared vertex-colour material', () => {
  expect(scene.children.map((child) => child.name).sort()).toEqual(Object.keys(size).sort());
  for (const child of scene.children) {
    const object = model(child.name);
    expect(object.children).toHaveLength(0);
    expect(object.material).toBe(model('Truck').material);
    const { geometry } = object;
    expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
    const triangles = (geometry.index?.count ?? 0) / 3;
    expect(triangles, child.name).toBeGreaterThan(2000);
    expect(triangles, child.name).toBeLessThan(11_000);
  }
});

it.each(Object.entries(size))('%s has an independent ground origin and correct scale', (name, target) => {
  const object = model(name);
  expect(object.position.toArray()).toEqual([0, 0, 0]);
  expect(object.scale.toArray()).toEqual([1, 1, 1]);
  const bounds = new Box3().setFromObject(object);
  expect(bounds.min.y).toBeCloseTo(0, 3);
  bounds
    .getSize(new Vector3())
    .toArray()
    .forEach((value, axis) => {
      expect(value / target[axis]!).toBeGreaterThan(0.85);
      expect(value / target[axis]!).toBeLessThan(1.15);
    });
});

it.each(Object.keys(size))('%s reserves saturated colour for small accents', (name) => {
  const colour = model(name).geometry.getAttribute('color');
  let bright = 0;
  for (let i = 0; i < colour.count; i++) {
    const rgb = [colour.getX(i), colour.getY(i), colour.getZ(i)];
    if (Math.max(...rgb) - Math.min(...rgb) > 0.65) bright++;
  }
  expect(bright / colour.count).toBeLessThan(0.05);
});

it('fits both jets in the open hangar and keeps the runway inside the graded site', () => {
  const hangar = model('Hangar');
  const bounds = new Box3().setFromObject(hangar);
  expect(bounds.min.x).toBeGreaterThanOrEqual(-285);
  expect(bounds.max.x).toBeLessThanOrEqual(285);
  expect(bounds.min.z).toBeGreaterThanOrEqual(-30);
  expect(bounds.max.z).toBeLessThanOrEqual(140);
  const centre = new Raycaster(new Vector3(0, 40, 5), new Vector3(0, -1, 0));
  expect(centre.intersectObject(hangar)[0]?.point.y).toBeGreaterThan(20);
  for (const [jet, x] of [
    ['JetA', -18],
    ['JetB', 18],
  ] as const) {
    const offset = new Vector3(x, 0.1, 5);
    const parked = new Box3().setFromObject(model(jet)).translate(offset);
    const bay = new Box3(new Vector3(x - 16, 0, -18), new Vector3(x + 16, 16, 21));
    expect(bay.containsBox(parked)).toBe(true);
    const down = new Raycaster(new Vector3(x, 40, 5), new Vector3(0, -1, 0));
    const floor = down.intersectObject(hangar)[0];
    expect(floor).toBeDefined();
    expect(floor!.point.y).toBeLessThanOrEqual(offset.y);
  }
  expect(model('JetA').geometry).not.toBe(model('JetB').geometry);
});

it('extends both runway ends and keeps the only thresholds outside the fortress strip', () => {
  const extension = model('RunwayExtension');
  const hangar = model('Hangar');
  const top = (mesh: Mesh, x: number, z: number) =>
    new Raycaster(new Vector3(x, 40, z), new Vector3(0, -1, 0)).intersectObject(mesh)[0]?.point.y;
  for (const sign of [-1, 1]) {
    expect(top(extension, sign * 284, 112)).toBeUndefined();
    expect(top(extension, sign * 285.01, 108)).toBeCloseTo(top(hangar, sign * 284.99, 108)!, 3);
    expect(top(extension, sign * 549, 112)).toBeDefined();
    expect(top(extension, sign * 551, 112)).toBeUndefined();
    expect(top(hangar, sign * 263, 96.4)).toBeLessThan(0.04);
    expect(top(extension, sign * 528, 96.4)).toBeGreaterThan(0.05);
    for (let z = 0; z <= 112; z += 4) expect(top(extension, sign * 410, z)).toBeDefined();
  }
  const shed = model('Maintenance');
  expect(top(shed, 30, 0)).toBeGreaterThan(15);
  for (const x of [-8, 0, 8]) {
    for (const z of [-6, 5, 16]) expect(top(shed, x, z)).toBeLessThanOrEqual(0.1);
  }
});
