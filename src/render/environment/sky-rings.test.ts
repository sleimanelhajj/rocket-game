import {
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Raycaster,
  Scene,
  Vector3,
} from 'three/webgpu';
import { createRingView } from './sky-rings';

const route = {
  origin: { x: 20, y: 50, z: 10 },
  dx: 0.6,
  dz: -0.8,
  rings: [100, 200, 300, 400].map((along) => ({
    along,
    radius: along / 10,
    x: 20 + along * 0.6,
    y: 50 + along / 2,
    z: 10 - along * 0.8,
  })),
};
const start = route.origin;

function setup() {
  const scene = new Scene();
  const view = createRingView(scene);
  const meshes = scene.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  expect(meshes).toHaveLength(2);
  const [lead, preview] = meshes as [InstancedMesh, InstancedMesh];
  return { scene, view, lead, preview };
}

it('aligns the next three scoring circles with the route and restores them on replay seeks', () => {
  const { view, lead, preview } = setup();
  expect(lead.visible || preview.visible).toBe(false);
  view.update(route, start);
  expect(lead.visible && preview.visible).toBe(true);
  expect(lead.count).toBe(1);
  expect(preview.count).toBe(2);
  const matrix = new Matrix4();
  function check(mesh: InstancedMesh, i: number, index: number) {
    mesh.getMatrixAt(i, matrix);
    const { x, y, z, radius } = route.rings[index]!;
    expect(new Vector3().setFromMatrixPosition(matrix)).toEqual(new Vector3(x, y, z));
    expect(new Vector3().setFromMatrixScale(matrix)).toEqual(new Vector3(radius, radius, radius));
    const normal = new Vector3(0, 0, 1).transformDirection(matrix);
    expect(normal.distanceTo(new Vector3(route.dx, 0, route.dz))).toBeCloseTo(0, 6);
  }
  check(lead, 0, 0);
  check(preview, 0, 1);
  check(preview, 1, 2);
  const version = lead.instanceMatrix.version;
  view.update(route, { ...start, x: 25 });
  expect(lead.instanceMatrix.version).toBe(version);
  // A miss far above and to the side still passes the first plane.
  view.update(route, { x: 160, y: 999, z: -10 });
  check(lead, 0, 1);
  check(preview, 1, 3);
  view.update(route, route.rings[2]!);
  expect(preview.visible).toBe(false);
  check(lead, 0, 3);
  view.update(route, route.rings[3]!);
  expect(lead.visible || preview.visible).toBe(false);
  view.update(route, start);
  check(lead, 0, 0);
  view.update({ ...route, rings: route.rings.slice(1) }, start);
  check(lead, 0, 1);
  view.update(undefined, start);
  expect(lead.visible || preview.visible).toBe(false);
  view.dispose();
});

it('can hide for impact and restore the same route with a clear sightline through the ring', () => {
  const { view, lead } = setup();
  view.update(route, start);
  view.update(undefined, start);
  view.update(route, start);
  expect(lead.visible).toBe(true);
  const { x, y, z, radius } = route.rings[0]!;
  const normal = new Vector3(route.dx, 0, route.dz);
  const ray = new Raycaster(new Vector3(x, y, z).addScaledVector(normal, -100), normal);
  expect(ray.intersectObject(lead)).toHaveLength(0);
  ray.ray.origin.y += radius;
  expect(ray.intersectObject(lead).length).toBeGreaterThan(0);
  view.dispose();
});

it('keeps centres open, previews translucent and releases shared resources once', () => {
  const { scene, view, lead, preview } = setup();
  const geometry = lead.geometry;
  expect(preview.geometry).toBe(geometry);
  const positions = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const radii = Array.from({ length: positions.count }, (_, i) =>
    Math.hypot(positions.getX(i), positions.getY(i)),
  );
  expect(Math.min(...radii)).toBeCloseTo(0.88);
  expect(Math.max(...radii)).toBeCloseTo(1.16);
  expect(colors.itemSize).toBe(4);
  const palette = new Set(radii.map((_, i) => new Color().fromBufferAttribute(colors, i).getHex()));
  expect(palette).toEqual(new Set([0xff980d, 0xffca28, 0xfff8ce]));
  expect(new Set(Array.from(radii, (_, i) => colors.getW(i)))).toEqual(new Set([0, 1]));
  const release = [vi.spyOn(geometry, 'dispose')];
  for (const mesh of [lead, preview]) {
    const material = mesh.material as MeshBasicMaterial;
    expect(material).toMatchObject({
      depthTest: true,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
      side: DoubleSide,
      forceSinglePass: true,
      opacity: mesh === lead ? 1 : 0.5,
    });
    release.push(vi.spyOn(mesh, 'dispose'), vi.spyOn(material, 'dispose'));
  }
  view.dispose();
  expect(scene.children).toHaveLength(0);
  for (const spy of release) expect(spy).toHaveBeenCalledOnce();
});
