// @vitest-environment node
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Scene,
  Vector3,
} from 'three/webgpu';
import { CIVIC_CENTRES, citySites, CITY_BOXES } from '@/config/city-sites';
import { TARGETS } from '@/config/target-course';
import { registerVillagePlants } from './civilian-scenery';
import { createSceneryImpact } from './scenery-impact';
import { addCityGardens } from './city-gardens';
import { setTreeStrikes } from './tree-strikes';

const targets = TARGETS.map((t) => ({
  ...t,
  x: t.east,
  z: -t.north,
  y: 20,
  range: Math.hypot(t.east, t.north),
}));
const sites = citySites({
  source: 'authored',
  targets,
  groundHeightAt: () => 20,
  halfExtent: 66000,
  seaLevel: 0,
});

function garden(site = sites[0]!) {
  const scene = new Scene(),
    parent = new Group();
  scene.add(parent);
  const geometry = new BoxGeometry(6, 10, 6),
    material = new MeshBasicMaterial();
  const shared = vi.fn();
  geometry.addEventListener('dispose', shared);
  material.addEventListener('dispose', shared);
  const models = new Map(
    ['Tree_Broadleaf_C_Far', 'Tree_Broadleaf_E_Far'].map((key) => [key, [{ geometry, material }]]),
  );
  registerVillagePlants(scene, async () => models);
  const dispose = addCityGardens(scene, parent, site);
  return { scene, parent, dispose, shared };
}

it.each(sites)('keeps $name parks off roads, occupied lots, walks and objectives', async (site) => {
  const { parent, dispose } = garden(site);
  await Promise.resolve();
  const surface = parent.getObjectByName('Pocket parks') as Mesh;
  const p = surface.geometry.getAttribute('position');
  expect(p.count).toBeGreaterThan(0);
  expect(targets.filter((t) => Math.hypot(t.x - site.x, t.z - site.z) < 100)).toHaveLength(
    CIVIC_CENTRES.some((c) => c.name === site.name) ? 0 : 2,
  );
  const outside = (x: number, z: number, margin: number) => {
    const clear = (cx: number, cz: number, w: number, d: number) =>
      Math.abs(x - cx) >= w / 2 + margin || Math.abs(z - cz) >= d / 2 + margin;
    return (
      site.roads.every((r) => clear(r.x, r.z, r.width, r.depth)) &&
      site.objects.every((o) => {
        const [w, , d] = CITY_BOXES[o.model]!;
        return clear(o.x, o.z, w, d);
      }) &&
      site.walkers.every((w) => clear(w.x + w.dx / 2, w.z, Math.abs(w.dx), 2)) &&
      targets.every((t) => clear(t.x, t.z, t.size[0], t.size[2]))
    );
  };
  for (let i = 0; i < p.count; i++) expect(outside(p.getX(i), p.getZ(i), 0)).toBe(true);
  const trees = parent.children.filter((o) => o instanceof InstancedMesh);
  expect(trees.length).toBeGreaterThan(0);
  expect(trees.length).toBeLessThanOrEqual(2);
  expect(trees.reduce((n, b) => n + b.count, 0)).toBeLessThanOrEqual(96);
  for (const batch of trees)
    for (let i = 0; i < batch.count; i++) {
      const m = new Matrix4();
      batch.getMatrixAt(i, m);
      const { x, z } = new Vector3().setFromMatrixPosition(m);
      expect(outside(x, z, 5)).toBe(true);
      for (const t of targets.filter((t) => Math.hypot(t.x - site.x, t.z - site.z) < 100)) {
        if (z >= t.z) expect(Math.abs(x * t.z - z * t.x) / t.range).toBeGreaterThan(12);
      }
    }
  dispose();
});

it('topples and restores borrowed trees without disposing the island library', async () => {
  const { parent, scene, dispose, shared } = garden();
  await Promise.resolve();
  const tree = parent.children.find((o) => o instanceof InstancedMesh)!;
  const surface = parent.getObjectByName('Pocket parks') as Mesh;
  const released = vi.fn();
  tree.addEventListener('dispose', released);
  surface.geometry.addEventListener('dispose', released);
  (surface.material as MeshStandardMaterial).addEventListener('dispose', released);
  const matrix = new Matrix4();
  tree.getMatrixAt(0, matrix);
  const impact = createSceneryImpact(scene);
  impact.start(new Vector3().setFromMatrixPosition(matrix), 12, 2);
  impact.update(2);
  const read = () => {
    const m = new Matrix4();
    tree.getMatrixAt(0, m);
    return m;
  };
  expect(read().equals(matrix)).toBe(false);
  impact.reset();
  expect(read().equals(matrix)).toBe(true);
  dispose();
  expect(parent.children).toHaveLength(0);
  expect(shared).not.toHaveBeenCalled();
  expect(released).toHaveBeenCalledTimes(3);
});

it('plants previously felled park trees on their sides even after late model delivery', async () => {
  const first = garden();
  await Promise.resolve();
  const root = new Matrix4();
  first.parent.children.find((m) => m instanceof InstancedMesh)!.getMatrixAt(0, root);
  const { x, y, z } = new Vector3().setFromMatrixPosition(root);
  first.dispose();
  const next = garden();
  setTreeStrikes(next.scene, [{ x, y, z, radius: 10, power: 1 }]);
  await Promise.resolve();
  const tree = next.parent.children.find((m) => m instanceof InstancedMesh)!;
  const pose = new Matrix4();
  tree.getMatrixAt(0, pose);
  expect(pose.elements[5]).toBeLessThan(0.15);
  setTreeStrikes(next.scene, []);
  tree.getMatrixAt(0, pose);
  expect(pose).toEqual(root);
  next.dispose();
});

it('ignores models delivered after disposal', async () => {
  const { parent, dispose } = garden();
  dispose();
  await Promise.resolve();
  expect(parent.children).toHaveLength(0);
});

it('keeps paths and lawns when vegetation is unavailable', () => {
  const scene = new Scene(),
    parent = new Group();
  const dispose = addCityGardens(scene, parent, sites[0]!);
  expect(parent.children.map((child) => child.name)).toEqual(['Pocket parks']);
  dispose();
  expect(parent.children).toHaveLength(0);
});
