import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
} from 'three/webgpu';
import { createSceneryImpact } from './scenery-impact';
import { setTreeStrikes } from './tree-strikes';

function build() {
  const scene = new Scene();
  const plot = new Group();
  plot.position.set(5, 0, 100);
  scene.add(plot);
  function batch(kind: string) {
    const mesh = new InstancedMesh(new BoxGeometry(6, 9, 8).translate(0, 4.5, 0), new MeshBasicMaterial(), 2);
    mesh.userData.impactKind = kind;
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(3, 0, 0));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(200, 0, 0));
    plot.add(mesh);
    return mesh;
  }
  return { scene, tree: batch('tree'), grass: batch('grass'), house: batch('building'), rock: batch('rock') };
}
it('breaks a tower at roof height, sparing part at base power and collapsing the whole at high power', () => {
  const { scene, house } = build();
  house.name = 'Tower';
  house.userData.box = [26, 72, 26];
  house.geometry = new BoxGeometry(26, 72, 26, 4, 12, 4).translate(0, 36, 0);
  const impact = createSceneryImpact(scene);
  function height(power: number) {
    impact.start(new Vector3(8, 72, 100), 10 * power, power);
    const fragment = scene.getObjectByName('impact-fragments') as Mesh;
    const original = fragment.geometry.getAttribute('position');
    const initialRoof = Array.from({ length: original.count }, (_, i) => original.getY(i)).filter(
      (y) => y === 72,
    ).length;
    impact.update(2);
    if (power === 1) {
      const remaining = Array.from({ length: original.count }, (_, i) => original.getY(i)).filter(
        (y) => y === 72,
      ).length;
      expect(remaining).toBeLessThan(initialRoof);
    }
    const p = fragment.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => p.getY(i));
  }
  const weak = height(1);
  expect(Math.max(...weak)).toBeGreaterThan(60);
  expect(weak.some((y) => y === 72)).toBe(true);
  expect(Math.max(...height(2))).toBeLessThan(9);
  impact.reset();
  expect(read(house).elements[5]).toEqual(1);
});
it.each(['ParkedCar', 'StreetLight'])('throws or topples %s and restores it', (name) => {
  const { scene, rock } = build();
  rock.name = name;
  rock.userData.impactKind = 'prop';
  const original = read(rock);
  const impact = createSceneryImpact(scene);
  impact.start(at, 20, 2);
  impact.update(0.7);
  expect(read(rock)).not.toEqual(original);
  impact.reset();
  expect(read(rock)).toEqual(original);
});
it('limits the real tower geometry and still collapses overflow instances', async () => {
  const bytes = readFileSync('public/assets/models/city.glb');
  const art = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const tower = art.scene.getObjectByName('Tower') as Mesh;
  const scene = new Scene();
  const row = new InstancedMesh(tower.geometry, tower.material, 10);
  row.userData.impactKind = 'building';
  row.userData.box = [26, 72, 26];
  row.name = 'Tower';
  scene.add(row);
  for (let i = 0; i < 10; i++)
    row.setMatrixAt(i, new Matrix4().makeTranslation((i % 5) * 32, 0, Math.floor(i / 5) * 32));
  const impact = createSceneryImpact(scene);
  impact.start(new Vector3(64, 0, 0), 240, 2);
  impact.update(1.4);
  const fragments = scene.children.filter((o) => o.name === 'impact-fragments') as Mesh[];
  expect(fragments.length).toBeGreaterThan(0);
  expect(fragments.length).toBeLessThanOrEqual(8);
  expect(fragments.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0)).toBeLessThanOrEqual(
    144000,
  );
  for (let i = 0; i < 10; i++) expect(read(row, i).elements[5]).toBeLessThan(0.1);
  impact.reset();
  expect(scene.children).toHaveLength(1);
});
it('tilts blades about the same root as the mast and releases the rotor on reset', () => {
  const { scene, tree, rock } = build();
  tree.name = 'Turbine';
  rock.name = 'Rotor';
  tree.userData.impactKind = rock.userData.impactKind = 'prop';
  const hub = new Vector3(0, 84, 5);
  rock.setMatrixAt(0, new Matrix4().makeRotationZ(0.4).setPosition(3, 84, 5));
  const impact = createSceneryImpact(scene);
  impact.start(at, 10, 1);
  impact.update(1.3);
  expect(rock.userData.impacted).toBe(true);
  expect(
    hub.applyMatrix4(read(tree)).distanceTo(new Vector3().setFromMatrixPosition(read(rock))),
  ).toBeLessThan(0.001);
  impact.reset();
  expect(rock.userData.impacted).toBeUndefined();
});
const at = new Vector3(5, 0, 100);
const read = (mesh: InstancedMesh, index = 0) => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  return matrix;
};
it('falls outward from roots, suppresses grass, breaks nearby textured buildings and restores all instances', () => {
  const { scene, tree, grass, house, rock } = build();
  const before = read(tree),
    far = read(tree, 1);
  const impact = createSceneryImpact(scene);
  impact.start(at, 12, 1);
  impact.update(1.4);
  expect(new Vector3(0, 1, 0).applyMatrix4(read(tree)).x).toBeGreaterThan(3);
  expect(read(grass).elements[5]).toBeLessThan(0.15);
  expect(read(house).elements[5]).toBeLessThan(0.01);
  expect(read(tree, 1)).toEqual(far);
  expect(read(rock).elements[12]).toBeGreaterThan(3);
  const fragment = scene.getObjectByName('impact-fragments') as Mesh;
  expect(fragment.geometry.getAttribute('uv')).toBeDefined();
  expect(fragment.geometry).not.toBe(house.geometry);
  expect(fragment.material).toBe(house.material);
  const dispose = vi.spyOn(fragment.geometry, 'dispose');
  impact.reset();
  expect(read(tree)).toEqual(before);
  expect(read(rock)).toEqual(before);
  expect(read(house)).toEqual(before);
  expect(read(grass)).toEqual(before);
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.getObjectByName('impact-fragments')).toBeUndefined();
});
it('keeps the first fall at a translated root across retries, overlapping blasts and history changes', () => {
  const { scene, tree } = build();
  const initial = read(tree);
  const impact = createSceneryImpact(scene);
  const strike = { x: at.x, y: at.y, z: at.z, radius: 4, power: 1 };
  tree.count = 1;
  tree.computeBoundingSphere();
  impact.start(at, strike.radius, strike.power);
  const bounds = tree.boundingSphere!.clone();
  impact.update(3);
  const fallen = read(tree);
  expect(fallen.elements[5]).toBeLessThan(0.15);
  expect(tree.boundingSphere).toEqual(bounds);
  expect(bounds.containsPoint(new Vector3(0, 9, 0).applyMatrix4(fallen))).toBe(true);
  impact.reset();
  tree.parent!.visible = false;
  const history = [strike];
  setTreeStrikes(scene, history);
  expect(read(tree)).toEqual(fallen);
  const version = tree.instanceMatrix.version;
  setTreeStrikes(scene, history);
  expect(tree.instanceMatrix.version).toBe(version);
  tree.parent!.visible = true;
  impact.start(new Vector3(10, 0, 100), 8, 2);
  impact.update(2);
  expect(read(tree)).toEqual(fallen);
  impact.reset();
  setTreeStrikes(scene, [strike, { ...strike, x: 10 }]);
  expect(read(tree)).toEqual(fallen);
  setTreeStrikes(scene, [{ ...strike, y: 14 }]);
  expect(read(tree)).toEqual(initial);
  setTreeStrikes(scene, history);
  setTreeStrikes(scene, []);
  expect(read(tree)).toEqual(initial);
});

it('resamples a camera-compacted tree batch without restoring stale slots', () => {
  const { scene, tree } = build();
  const impact = createSceneryImpact(scene);
  impact.start(at, 12, 1);
  impact.update(0.2);
  const local = new Matrix4().makeTranslation(4, 0, 0);
  tree.setMatrixAt(0, local);
  tree.instanceMatrix.needsUpdate = true;
  impact.update(1);
  expect(read(tree)).not.toEqual(local);
  impact.reset();
  expect(read(tree)).toEqual(local);
});
it('leaves an edge of the original building standing, freezes on pause and never overwrites a streamed batch', () => {
  const { scene, tree } = build();
  const impact = createSceneryImpact(scene);
  impact.start(new Vector3(0, 0, 100), 10, 1);
  impact.update(0.4);
  const before = read(tree);
  impact.update(0);
  expect(read(tree)).toEqual(before);
  const streamed = new Matrix4().makeTranslation(270, 0, 280);
  tree.setMatrixAt(0, streamed);
  tree.instanceMatrix.needsUpdate = true;
  impact.update(1);
  const fragment = scene.getObjectByName('impact-fragments') as Mesh;
  const pos = fragment.geometry.getAttribute('position');
  let high = 0,
    low = 0;
  for (let i = 0; i < pos.count; i++)
    if (pos.getY(i) > 7) high++;
    else if (pos.getY(i) < 2) low++;
  expect(high).toBeGreaterThan(0);
  expect(low).toBeGreaterThan(0);
  impact.reset();
  expect(read(tree)).toEqual(streamed);
});

it('covers gravel and blades beside the pad and at the waterline', async () => {
  const { createVerge } = await import('./verge');
  const group = new Group();
  const verge = createVerge(group, 22);
  const world = {
    groundHeightAt: () => 0,
    seaLevel: 0,
    launchPad: { x: 0, z: 0, heightM: 0 },
  } as unknown as import('@/sim/world').IslandWorld;
  verge.update(world, { x: 0, y: 0, z: 0 }, true);
  expect(group.children).toHaveLength(2);
  for (const bed of group.children)
    expect(bed.children.map((o) => o.userData.impactKind)).toEqual(['rock', 'rock', 'grass', 'grass']);
  verge.dispose();
});

it('delays distant wall chips until the front arrives and leaves the far wall standing', () => {
  const { scene, house } = build();
  house.userData.box = [6, 9, 8];
  const impact = createSceneryImpact(scene);
  impact.start(new Vector3(-94, 4.5, 100), 110, 2);
  const fragment = scene.getObjectByName('impact-fragments') as Mesh;
  const vertices = fragment.geometry.getAttribute('position');
  const before = vertices.array.slice();
  impact.update(0.17);
  expect(fragment.visible).toBe(false);
  expect(read(house).elements[5]).toBe(1);
  expect(vertices.array).toEqual(before);
  impact.update(1.3);
  expect(vertices.array).not.toEqual(before);
  expect(fragment.visible).toBe(true);
  expect(read(house).elements[5]).toBeLessThan(0.01);
  for (let i = 0; i < vertices.count; i++) if (before[i * 3] === 3) expect(vertices.getX(i)).toBe(3);
  impact.reset();
});
