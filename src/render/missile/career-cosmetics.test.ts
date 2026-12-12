import { readFileSync } from 'node:fs';
import { Group, Mesh, Vector2, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_MODELS } from '@/config/missile-visuals';
import { createGlbMissileView } from './missile-view';
import { createCareerCosmetics } from './career-cosmetics';

async function instance() {
  const data = readFileSync('public/' + VEHICLE_MODELS.missile.url);
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const view = createGlbMissileView(asset.scene);
  const mesh = (name: string): Mesh => {
    const part = view.object.getObjectByName(name);
    if (!(part instanceof Mesh)) throw Error('Missing art: ' + name);
    return part;
  };
  return { view, mesh, cosmetics: createCareerCosmetics(view.object) };
}

it('shows the purchased Blender artwork only, using every original triangle once', async () => {
  const { view, mesh, cosmetics } = await instance();
  const original = mesh('fins');
  const indices = Array.from(original.geometry.index?.array ?? []);
  cosmetics.update(0);
  expect(original.visible).toBe(false);
  expect(mesh('wings').visible).toBe(false);
  const horizontal = mesh('career-horizontal');
  const vertical = mesh('career-vertical');
  const full = mesh('career-wing');
  for (let level = 0; level <= 3; level++) {
    cosmetics.update(level);
    expect(horizontal.visible).toBe(level >= 1);
    expect(vertical.visible).toBe(level >= 2);
    expect(full.visible).toBe(level >= 3);
  }
  const all: number[] = [];
  for (const [part, long, short] of [
    [horizontal, 'x', 'y'],
    [vertical, 'y', 'x'],
  ] as const) {
    expect(part.material).toBe(original.material);
    const chosen = Array.from(part.geometry.index?.array ?? []);
    expect(chosen.length).toBe(indices.length / 2);
    for (const i of chosen) {
      const point = new Vector3().fromBufferAttribute(part.geometry.getAttribute('position'), i);
      point.applyQuaternion(part.quaternion);
      expect(Math.abs(point[long])).toBeGreaterThan(Math.abs(point[short]));
    }
    all.push(...chosen);
  }
  expect(all.sort()).toEqual(indices.slice().sort());
  expect(Array.from(original.geometry.index?.array ?? [])).toEqual(indices);
  expect(full.geometry).toBe(mesh('wings').geometry);
  cosmetics.dispose();
  view.dispose();
});

it.each(['pitch', 'yaw'] as const)(
  'animates both halves of the %s pair in the requested view',
  async (axis) => {
    const { view, mesh, cosmetics } = await instance();
    cosmetics.update(2);
    const horizontal = axis === 'pitch';
    const pair = mesh(horizontal ? 'career-horizontal' : 'career-vertical');
    pair.updateMatrix();
    const rest = pair.matrix.clone();
    const points = pair.geometry.getAttribute('position');
    // Orthographic screen axes. The model's right is -X and its top is +Y.
    const project = (point: Vector3) => {
      const p = point.clone().applyMatrix4(pair.matrix);
      return horizontal ? new Vector2(p.z, p.y) : new Vector2(p.x, -p.z);
    };
    for (const sign of [-1, 1]) {
      const side = Array.from(pair.geometry.index!.array)
        .map((i) => new Vector3().fromBufferAttribute(points, i))
        .filter((p) => sign * p.clone().applyMatrix4(rest)[horizontal ? 'x' : 'y'] > 0)
        .sort((a, b) => a.z - b.z);
      const back = side[0]!;
      const front = side[side.length - 1]!;
      const direction = () => project(front).sub(project(back)).normalize();
      cosmetics.update(2);
      pair.updateMatrix();
      const initial = direction();
      const anchor = new Vector3(0, 0, (front.z + back.z) / 2);
      const center = anchor.clone().applyMatrix4(rest);
      for (const input of [1, -1]) {
        cosmetics.update(2, { pitch: 0, yaw: 0, roll: 0, [axis]: input });
        pair.updateMatrix();
        const rotated = direction();
        expect(Math.atan2(initial.cross(rotated), initial.dot(rotated))).toBeCloseTo(input * 0.1, 6);
        expect(anchor.clone().applyMatrix4(pair.matrix).distanceTo(center)).toBeLessThan(1e-6);
      }
    }
    cosmetics.dispose();
    view.dispose();
  },
);

it('applies bounded animation to unlocked layers and resets with neutral input', async () => {
  const { view, mesh, cosmetics } = await instance();
  cosmetics.update(1);
  const layers = ['career-horizontal', 'career-vertical', 'career-wing'].map(mesh);
  const poses = layers.map((layer) => layer.quaternion.clone());
  const diff = () => layers.map((layer, i) => layer.quaternion.angleTo(poses[i] ?? layer.quaternion));
  const steering = { pitch: 2, yaw: -1, roll: 1 };
  cosmetics.update(1, steering);
  expect(diff()[0]).toBeCloseTo(0.1);
  expect(diff()[1]).toBeCloseTo(0);
  expect(diff()[2]).toBeCloseTo(0);
  for (let n = 0; n < 10; n++) cosmetics.update(3, steering);
  expect(diff()[0]).toBeCloseTo(0.1);
  expect(diff()[1]).toBeCloseTo(0.1);
  expect(diff()[2]).toBeCloseTo(0.05);
  cosmetics.update(3);
  for (const angle of diff()) expect(angle).toBeCloseTo(0);
  cosmetics.dispose();
  view.dispose();
});

it('restores the exact scene on sandbox entry and disposal, releasing only owned geometry', async () => {
  const { view, mesh, cosmetics } = await instance();
  const source = mesh('fins');
  const shared = vi.spyOn(source.geometry, 'dispose');
  const sharedWing = vi.spyOn(mesh('wings').geometry, 'dispose');
  const parent = source.parent;
  const ids = () => parent?.children.map((c) => c.uuid);
  const original = ids();
  cosmetics.update(undefined);
  expect(ids()).toEqual(original);
  source.visible = false;
  cosmetics.update(3);
  const pair = mesh('career-horizontal');
  const release = vi.spyOn(pair.geometry, 'dispose');
  cosmetics.update(undefined);
  expect(ids()).toEqual(original);
  expect(source.visible).toBe(false);
  expect(mesh('wings').visible).toBe(true);
  source.visible = true;
  cosmetics.update(2);
  expect(mesh('career-horizontal')).toBe(pair);
  cosmetics.dispose();
  cosmetics.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  expect(shared).not.toHaveBeenCalled();
  expect(sharedWing).not.toHaveBeenCalled();
  expect(ids()).toEqual(original);
  expect(source.visible).toBe(true);
  view.dispose();
});

it('does not invent replacement art for a fallback view', () => {
  const root = new Group();
  const cosmetics = createCareerCosmetics(root);
  cosmetics.update(3, undefined, 0.3);
  expect(root.children).toHaveLength(0);
  cosmetics.dispose();
});

it('keeps the starter silhouette bare on the pad and restores the original trim', async () => {
  const { view, mesh, cosmetics } = await instance();
  const trim = view.object.getObjectByName('intake');
  for (const level of [0, 1, 0]) {
    cosmetics.update(level);
    expect(trim?.visible).toBe(level > 0);
    expect(mesh('fins').visible).toBe(false);
    expect(mesh('wings').visible).toBe(false);
    expect(mesh('career-horizontal').visible).toBe(level > 0);
    expect(mesh('career-vertical').visible).toBe(false);
    expect(mesh('career-wing').visible).toBe(false);
  }
  cosmetics.update(undefined);
  expect(trim?.visible).toBe(true);
  cosmetics.dispose();
  view.dispose();
});

it.each(['nose', 'career-horizontal', 'career-vertical', 'career-wing'])(
  'breaks off only one piece of %s, holds on pause and restores on retry',
  async (name) => {
    const { view, mesh, cosmetics } = await instance();
    const names = ['nose', 'career-horizontal', 'career-vertical', 'career-wing'];
    const level = names.indexOf(name);
    cosmetics.update(level);
    const original = view.object.getObjectByName(name)!;
    cosmetics.update(level, undefined, 0);
    const pivot = view.object.getObjectByName('career-breakaway')!;
    expect(pivot).toBeDefined();
    expect(pivot.children).toHaveLength(1);
    for (const [i, layer] of names.entries()) {
      expect(view.object.getObjectByName(layer)?.visible).toBe(i < level);
    }
    const loose = pivot.children[0]!;
    view.object.updateMatrixWorld();
    expect(loose.matrixWorld.elements).toEqual(original.matrixWorld.elements);
    if (level === 0) {
      expect(view.object.getObjectByName('career-remainder')).toBeUndefined();
      expect(loose.children.map((part) => (part as Mesh).geometry)).toEqual(
        original.children.map((part) => (part as Mesh).geometry),
      );
    } else {
      const source = mesh(name);
      const remaining = mesh('career-remainder');
      const half = loose as Mesh;
      expect(remaining.material).toBe(source.material);
      expect(half.material).toBe(source.material);
      const indices = (part: Mesh) => Array.from(part.geometry.index!.array);
      expect(indices(half)).toHaveLength(indices(source).length / 2);
      expect([...indices(remaining), ...indices(half)].sort()).toEqual(indices(source).sort());
      expect(remaining.matrixWorld.elements).toEqual(original.matrixWorld.elements);
    }
    const start = pivot.position.clone();
    cosmetics.update(level, undefined, 0.45);
    expect(pivot.visible).toBe(true);
    expect(pivot.position.distanceTo(start)).toBeGreaterThan(1);
    expect(Math.abs(pivot.quaternion.w)).toBeLessThan(0.99);
    const paused = pivot.position.clone();
    const rotation = pivot.quaternion.clone();
    cosmetics.update(level, undefined, 0.45);
    expect(pivot.position).toEqual(paused);
    expect(pivot.quaternion.equals(rotation)).toBe(true);
    cosmetics.update(level, undefined, 1.1);
    expect(pivot.visible).toBe(false);
    expect(original.visible).toBe(false);
    cosmetics.update(level);
    expect(view.object.getObjectByName('career-breakaway')).toBeUndefined();
    expect(original.visible).toBe(true);
    cosmetics.update(level, undefined, 0.1);
    expect(view.object.getObjectByName('career-breakaway')).toBe(pivot);
    expect(pivot.visible).toBe(true);
    cosmetics.update(undefined);
    expect(view.object.getObjectByName('career-breakaway')).toBeUndefined();
    expect(view.object.getObjectByName('nose')?.visible).toBe(true);
    cosmetics.dispose();
    view.dispose();
  },
);

it('releases cached breakaway selections once and leaves the shared artwork intact', async () => {
  const { view, mesh, cosmetics } = await instance();
  const shared = vi.spyOn(mesh('nose001').geometry, 'dispose');
  cosmetics.update(0, undefined, 0.1);
  cosmetics.update(3, undefined, 0.1);
  expect(view.object.getObjectByName('nose')?.visible).toBe(true);
  const half = vi.spyOn(mesh('career-loose').geometry, 'dispose');
  const rest = vi.spyOn(mesh('career-remainder').geometry, 'dispose');
  cosmetics.dispose();
  cosmetics.dispose();
  expect(half).toHaveBeenCalledTimes(1);
  expect(rest).toHaveBeenCalledTimes(1);
  expect(shared).not.toHaveBeenCalled();
  expect(view.object.getObjectByName('career-costume')).toBeUndefined();
  view.dispose();
});

it('keeps the attached piece moving independently after separation', async () => {
  const { view, mesh, cosmetics } = await instance();
  cosmetics.update(2, { pitch: 0, yaw: 1, roll: 0 }, 0.25);
  view.object.updateMatrixWorld();
  const loose = mesh('career-loose').matrixWorld.clone();
  cosmetics.update(2, { pitch: 0, yaw: -1, roll: 0 }, 0.25);
  view.object.updateMatrixWorld();
  expect(mesh('career-loose').matrixWorld).toEqual(loose);
  expect(mesh('career-remainder').matrixWorld).toEqual(mesh('career-vertical').matrixWorld);
  cosmetics.dispose();
  view.dispose();
});

it('starts a reused piece at the new pose when steering changes on retry', async () => {
  const { view, mesh, cosmetics } = await instance();
  cosmetics.update(1, { pitch: 1, yaw: 0, roll: 0 }, 0.2);
  cosmetics.update(1);
  cosmetics.update(1, { pitch: -1, yaw: 0, roll: 0 }, 0);
  view.object.updateMatrixWorld();
  const source = mesh('career-horizontal').matrixWorld.elements;
  const loose = mesh('career-loose').matrixWorld.elements;
  loose.forEach((entry, i) => expect(entry).toBeCloseTo(source[i]!, 8));
  cosmetics.dispose();
  view.dispose();
});
