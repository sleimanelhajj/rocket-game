import { readFileSync } from 'node:fs';
import { Mesh, Raycaster, Scene, Vector3, type Object3D, type MeshStandardMaterial } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { courseBurstFor } from '@/config/effects';
import { TARGETS, type CourseTarget } from '@/config/target-course';
import { DEFAULT_CAREER } from '@/config/career';
import { coursePieces, courseSplash, targetPose } from '@/sim/world/target-course';
import { attachTruckRoutes } from '@/sim/world/course-roads';
import { damageAfter, NO_DAMAGE, readDamage } from '@/sim/world/building-damage';
import { createCourseView } from './course-view';

const course = TARGETS.map((spec): CourseTarget => ({
  ...spec,
  x: spec.east,
  y: 42,
  z: -spec.north,
  range: Math.hypot(spec.east, spec.north),
}));
// The runner has a dedicated model. Keep the vehicle and building fixtures
// scoped to the shared course asset.
const scout = course.find((t) => t.model === 'Scout')!;
const landmarks = course.filter((t) => t !== scout);
const targets = attachTruckRoutes(landmarks, () => 42);
const trucks = targets.filter((t) => t.road);
const first = trucks[0]!;
const focus = targets[0]!;
const asset = (name = 'course-01') =>
  new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/' + name + '.glb')).buffer,
    '',
  );
const mesh = (scene: Object3D, name: string) => scene.getObjectByName(name) as Mesh;

afterEach(() => vi.restoreAllMocks());

it.each(['basic', 'full'])('uses an uncrewed truck throughout the %s opener', async (mode) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  vi.resetModules();
  try {
    const { TARGETS: portal } = await import('@/config/target-course');
    expect(portal.map((t) => t.id)).toEqual(TARGETS.map((t) => t.id));
    expect(portal[0]).toEqual({ ...TARGETS[0], name: 'Uncrewed truck', model: 'Recon' });
    const truck = { ...scout, ...portal[0]! };
    const shared = await asset();
    const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(shared);
    const scene = new Scene();
    const view = createCourseView(scene, [truck]);
    view.update(true, truck, 4, null);
    const prop = mesh(scene, 'course-prop-41');
    await vi.waitFor(() => expect(prop.castShadow).toBe(true));
    expect(load.mock.calls.map(([url]) => url)).toEqual(['/assets/models/course-01.glb']);
    expect(prop.scale.x).toBe(0.55);
    expect(prop.geometry).toBe(mesh(shared.scene, 'Truck').geometry);
    expect(prop.position.z).toBe(truck.z + 14);
    const point = { ...truck, x: truck.x + 9, z: truck.z + 65 };
    const hit = courseSplash([truck], point, 31, DEFAULT_CAREER.levels)!;
    expect(hit?.id).toBe(41);
    view.update(true, point, 31, hit, [41], 0.4, 10);
    expect(prop.geometry).not.toBe(mesh(shared.scene, 'Truck').geometry);
    expect(prop.position.z).toBe(point.z);
    expect(prop.rotation.x).toBe(0);
    expect(scene.getObjectByName('advance-scout')).toBeUndefined();
    view.update(true, truck, 0, null);
    expect(prop.position.z).toBe(truck.z);
    expect(prop.geometry).toBe(mesh(shared.scene, 'Truck').geometry);
    view.dispose();
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

it('replaces the scout marker, advances the runner, tumbles on contact and restarts on retry', async () => {
  const [shared, runner] = await Promise.all([asset(), asset('scout')]);
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
    if (url === '/assets/models/scout.glb') return runner;
    if (url === '/assets/models/course-01.glb') return shared;
    throw Error('Unexpected model ' + url);
  });
  const scene = new Scene();
  const view = createCourseView(scene, [scout, focus]);
  view.update(true, scout, 0, null);
  const marker = mesh(scene, 'course-prop-' + scout.id);
  expect(marker.visible).toBe(true);
  await vi.waitFor(() => expect(scene.getObjectByName('advance-scout')).toBe(runner.scene));
  const actor = runner.scene;
  const thigh = mesh(actor, 'ThighL');
  view.update(true, scout, 0, null);
  expect(marker.visible).toBe(false);
  expect(actor.visible).toBe(true);
  const start = actor.position.clone();
  expect(start.toArray()).toEqual([scout.x, scout.y + 0.02, scout.z]);
  const angle = thigh.rotation.x;
  view.update(true, scout, 4, null);
  expect(actor.position.z).toBeCloseTo(start.z + 14);
  expect(thigh.rotation.x).not.toBeCloseTo(angle);
  view.update(true, scout, 20, null);
  expect(actor.position.z).toBeCloseTo(start.z + 65);
  const stopped = thigh.rotation.x;
  view.update(true, scout, 31, null);
  expect(actor.position.z).toBeCloseTo(start.z + 65);
  expect(thigh.rotation.x).toBeCloseTo(stopped);
  const point = { ...scout, x: scout.x + 9, z: scout.z + 65 };
  const hit = courseSplash([scout], point, 31, DEFAULT_CAREER.levels)!;
  expect(hit?.id).toBe(scout.id);
  expect(courseSplash([scout], { ...point, x: scout.x + 11 }, 31, DEFAULT_CAREER.levels)).toBeUndefined();
  view.update(true, point, 31, hit, [scout.id], 0.4, 10);
  expect(actor.visible).toBe(true);
  expect(actor.position.x).toBeLessThan(scout.x);
  expect(actor.position.y).toBeGreaterThan(scout.y + 1);
  view.update(true, point, 31, hit, [], 2, 10);
  expect(actor.visible).toBe(false);
  expect(marker.visible).toBe(false);
  view.update(true, scout, 0, null, [scout.id]);
  expect(actor.visible).toBe(false);
  view.update(true, scout, 0, null);
  expect(actor.visible).toBe(true);
  expect(actor.position).toEqual(start);
  expect(thigh.rotation.x).toBeCloseTo(angle);
  expect(load).toHaveBeenCalledTimes(2);
  const release = vi.spyOn(thigh.geometry, 'dispose');
  view.dispose();
  expect(release).toHaveBeenCalledOnce();
});

const buildings = targets.filter((site) => site.model === 'Hangar' || site.model === 'Barracks');

it('places three independent aircraft, keeps both runway ends and restores only the cleared hangar', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const airfield = targets.filter((t) => t.model === 'Hangar');
  const main = airfield[0]!,
    workshop = airfield[1]!;
  const view = createCourseView(scene, airfield);
  onTestFinished(() => view.dispose());
  view.update(true, main, 0, null);
  await Promise.resolve();
  view.update(true, main, 0, null);
  const east = mesh(scene, 'course-prop-44');
  expect(east.geometry.uuid).toBe(mesh(gltf.scene, 'Maintenance').geometry.uuid);
  const extension = mesh(scene, 'runway-extension');
  expect(extension.geometry).toBe(mesh(gltf.scene, 'RunwayExtension').geometry);
  expect(extension.getWorldPosition(new Vector3())).toEqual(mesh(scene, 'course-prop-7').position);
  const left = mesh(scene, 'parked-7-JetA'),
    right = mesh(scene, 'parked-7-JetB');
  const serviced = mesh(scene, 'parked-44-JetB');
  for (const [plane, x] of [
    [left, -18],
    [right, 18],
    [serviced, 410],
  ] as const) {
    expect(plane.position.x).toBe(main.x + x);
    expect(plane.position.y).toBeCloseTo(main.y + 0.22);
    expect(plane.position.z).toBe(main.z + 5);
    expect(plane.visible).toBe(true);
  }
  const jet = right.geometry;
  expect(serviced.geometry).toBe(jet);
  const at = { ...workshop, z: workshop.z + 14, y: workshop.y + 3, full: true, power: 1.3, radius: 40 };
  const sample = (dt: number) => view.update(true, at, 7, workshop, [], dt, at.radius, at.power);
  sample(0.8);
  expect(right.geometry).toBe(jet);
  expect(serviced.geometry).not.toBe(jet);
  const pos = () => serviced.geometry.getAttribute('position').array;
  const flying = pos().slice();
  sample(0);
  expect(pos().every((v, i) => v === flying[i])).toBe(true);
  sample(2.5);
  const wreck = pos().slice();
  expect(wreck.some((v, i) => Math.abs(v - flying[i]!) > 0.5)).toBe(true);
  view.update(true, main, 0, null, [44], 0, 0, 1, new Map([['target:44', at]]));
  expect(pos().every((v, i) => v === wreck[i])).toBe(true);
  view.update(true, main, 0, null);
  expect(serviced.geometry).toBe(jet);
  sample(0.8);
  expect(pos().every((v, i) => v === flying[i])).toBe(true);
  view.update(true, main, 0, main, [], 1, 20);
  expect(right.geometry).not.toBe(jet);
  expect(left.geometry).not.toBe(mesh(gltf.scene, 'JetA').geometry);
  expect(serviced.geometry).toBe(jet);
  expect(extension.geometry).toBe(mesh(gltf.scene, 'RunwayExtension').geometry);
  view.update(true, focus, 0, null);
  expect(left.visible || right.visible || serviced.visible).toBe(false);
});

it('holds an earlier aircraft wreck in place during and after a hit in the other bay', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(await asset());
  const main = targets.find((t) => t.id === 7)!;
  const scene = new Scene();
  const view = createCourseView(scene, [main]);
  onTestFinished(() => view.dispose());
  view.update(true, main, 0, null);
  await Promise.resolve();
  const at = { x: main.x - 18, z: main.z + 29, y: main.y + 1, radius: 16, power: 1, full: true };
  const other = { ...at, x: main.x + 18, full: false };
  const left = mesh(scene, 'parked-7-JetA');
  const intact = left.geometry;
  const damage = new Map([
    ['jet:7:JetA', at],
    ['target:7', { ...at, full: false }],
  ]);
  view.update(true, main, 0, null, [], 0, 0, 1, damage);
  expect(left.geometry).not.toBe(intact);
  const settled = left.geometry.getAttribute('position').array.slice();
  view.update(true, other, 0, null, [], 0.35, other.radius, 1, damage);
  expect(left.geometry.getAttribute('position').array.every((v, i) => v === settled[i])).toBe(true);
  damage.set('target:7', other);
  view.update(true, main, 0, null, [], 0, 0, 1, damage);
  expect(left.geometry.getAttribute('position').array.every((v, i) => v === settled[i])).toBe(true);
  view.update(true, main, 0, null);
  expect(left.geometry).toBe(intact);
});

it('keeps cleared radar rubble at the same location after a reload', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(await asset());
  const site = targets.find((t) => t.model === 'Radar')!;
  const at = { ...site, x: site.x + 3, y: site.y + 8 };
  const scene = new Scene();
  const view = createCourseView(scene, [site]);
  onTestFinished(() => view.dispose());
  view.update(true, site, 0, null);
  await Promise.resolve();
  const world = { targets: [site], halfExtent: 10000, seaLevel: 0, groundHeightAt: () => 0 };
  expect(damageAfter(world, NO_DAMAGE, at, 20, 1)).toBe(NO_DAMAGE);
  view.update(true, at, 0, site, [], 4, 20, 1);
  const prop = mesh(scene, 'course-prop-' + site.id);
  const settled = prop.geometry.getAttribute('position').array.slice();
  const saved = readDamage([...damageAfter(world, NO_DAMAGE, at, 20, 1, site)]);
  view.update(true, site, 0, null);
  view.update(true, site, 0, null, [site.id], 0, 0, 1, saved);
  expect(prop.visible).toBe(true);
  expect(prop.geometry.getAttribute('position').array.every((v, i) => v === settled[i])).toBe(true);
});

it('keeps the radar rim moving together before separation on the course clock', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const radar = targets.find((t) => t.model === 'Radar')!;
  const scene = new Scene();
  const view = createCourseView(scene, [radar]);
  onTestFinished(() => view.dispose());
  view.update(true, radar, 0, null);
  await Promise.resolve();
  view.update(true, radar, 0, radar, [], 0);
  const position = mesh(scene, 'course-prop-' + radar.id).geometry.getAttribute('position');
  const rim = (x: number) => {
    let best = Infinity,
      index = 0;
    for (let i = 0; i < position.count; i++) {
      const d = Math.hypot(position.getX(i) - x, position.getY(i) - 12.8, position.getZ(i) - 1);
      if (d < best) {
        best = d;
        index = i;
      }
    }
    return () => new Vector3().fromBufferAttribute(position, index);
  };
  const a = rim(-7.68),
    b = rim(7.68),
    span = a().distanceTo(b());
  view.update(true, radar, 0, radar, [], courseBurstFor('Radar').delay + 0.52);
  expect(Math.abs(a().y - b().y)).toBeGreaterThan(5);
  expect(a().distanceTo(b())).toBeCloseTo(span, 4);
});

it.each(['Barracks', 'Hangar', 'Headquarters'])(
  'restores saved %s damage without a clear and keeps rubble through another strike',
  async (model) => {
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(await asset());
    const site = targets.find((t) => t.model === model)!;
    const scene = new Scene();
    const view = createCourseView(scene, [site]);
    view.update(true, site, 0, null);
    await Promise.resolve();
    const prop = mesh(scene, 'course-prop-' + site.id);
    const intact = prop.geometry;
    const contact = { x: site.x + 10, y: site.y + 6, z: site.z, radius: 8, power: 2, full: false };
    const key = 'target:' + site.id;
    const damage = new Map([[key, contact]]);
    view.update(true, contact, 0, null, [], 3, contact.radius, contact.power);
    const vertices = () => prop.geometry.getAttribute('position').array;
    const settled = vertices().slice();
    view.update(true, site, 0, null);
    expect(prop.geometry).toBe(intact);
    view.update(true, site, 0, null, [], 0, 0, 1, damage);
    expect(prop.geometry).not.toBe(intact);
    expect(vertices().every((n, i) => n === settled[i])).toBe(true);
    const roof = () => {
      const position = prop.geometry.getAttribute('position');
      let peak = 0;
      for (let i = 0; i < position.count; i++) peak = Math.max(peak, position.getY(i));
      return peak;
    };
    const standing = roof();
    view.update(true, site, 0, site, [site.id], 0, 12, 1, damage);
    expect(prop.geometry).not.toBe(intact);
    expect(roof()).toBeCloseTo(standing);
    const repeat = vertices().slice();
    const release = vi.spyOn(prop.geometry, 'dispose');
    view.update(true, site, 0, site, [site.id], 0.5, 12, 1, damage);
    expect(vertices().some((n, i) => Math.abs(n - repeat[i]!) > 1)).toBe(true);
    damage.set(key, { ...contact, full: true });
    view.update(true, site, 0, null, [], 0, 0, 1, damage);
    expect(release).toHaveBeenCalledOnce();
    const rubble = roof();
    expect(rubble).toBeLessThan(standing);
    view.update(true, site, 0, site, [], 0.02, 12, 1, damage);
    expect(roof()).toBe(rubble);
    view.update(true, site, 0, null);
    expect(prop.geometry).toBe(intact);
    view.dispose();
  },
);

it('assembles a fortified Headquarters and leaves the original yard intact', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const hq = targets.find((t) => t.model === 'Headquarters')!;
  const source = mesh(gltf.scene, 'Barracks');
  const before = source.geometry.getAttribute('position').array.slice();
  view.update(true, hq, 0, null);
  await Promise.resolve();
  const prop = mesh(scene, 'course-prop-' + hq.id);
  const intact = prop.geometry;
  expect(prop.material).toBe(source.material);
  expect(intact).not.toBe(source.geometry);
  intact.computeBoundingBox();
  expect(intact.boundingBox?.max.y).toBeGreaterThan(24);
  expect(intact.boundingBox?.max.y).toBeLessThan(28);
  expect(source.geometry.getAttribute('position').array).toEqual(before);
  view.update(true, hq, 0, hq, [hq.id], 0.4);
  expect(prop.geometry).not.toBe(intact);
  view.update(true, hq, 0, null, []);
  expect(prop.geometry).toBe(intact);
  const release = vi.spyOn(intact, 'dispose');
  view.dispose();
  expect(release).toHaveBeenCalledOnce();
});
it('assembles the army base and keeps one wing intact on the first impact', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const site = targets.find((t) => t.id === 43)!;
  view.update(true, site, 1, null, [28, 42]);
  await Promise.resolve();
  const props: Mesh[] = [];
  scene.traverse((o) => {
    if (o instanceof Mesh && o.name === 'course-prop-43') props.push(o);
  });
  expect(props.length).toBeGreaterThanOrEqual(8);
  const original = props.map((p) => p.geometry);
  view.update(true, site, 1, site, [28, 42], 0.3, 40, 1.2);
  const changed = props.filter((p, i) => p.geometry !== original[i]);
  expect(changed.length).toBeGreaterThan(0);
  expect(changed.length).toBeLessThan(props.length);
  view.dispose();
});
it.each(buildings.filter((t) => t.id !== 43))(
  'scatters the original $model, settles once and preserves adjacent scenery',
  async (site) => {
    const gltf = await asset();
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    const scene = new Scene();
    const view = createCourseView(scene, targets);
    view.update(true, site, 1, null, []);
    await Promise.resolve();
    const building = mesh(scene, 'course-prop-' + site.id);
    const source = building.geometry;
    const original = source.getAttribute('position').array.slice();
    const at = { x: site.x, y: site.y + 2, z: site.z + site.size[2] / 2 };
    view.update(true, at, 1, site, [site.id], 0);
    expect(building.visible).toBe(true);
    const broken = building.geometry;
    expect(broken).not.toBe(source);
    expect(broken.getAttribute('position').count).toBeLessThan(65_536);
    const positions = broken.getAttribute('position');
    const colours = broken.getAttribute('color');
    const originalColours = colours.array.slice();
    const heightAt = (x: number, z: number, below = Infinity) => {
      building.updateMatrixWorld();
      const ray = new Raycaster(new Vector3(site.x + x, site.y + 40, site.z + z), new Vector3(0, -1, 0));
      return (
        ray.intersectObject(building).find((hit) => hit.point.y - building.position.y < below)!.point.y -
        building.position.y
      );
    };
    // The maintenance aircraft is under an open skylight. Check both raised service roofs.
    const maintenance = site.briefing === 'Maintenance';
    const roof = () => (maintenance ? heightAt(-29, 0) : heightAt(0, 0));
    expect(roof()).toBeGreaterThan(site.size[1] * 0.9);
    const hangar = site.model === 'Hangar';
    const neighbour = () => (maintenance ? heightAt(29, 0) : hangar ? heightAt(57, 12) : heightAt(33, 6));
    const roofHeight = neighbour();
    // The maintenance floor lies inside the wreckage. Sample its painted taxi line below the rubble.
    const paving = () => (maintenance ? heightAt(0, 18, 0.1) : hangar ? heightAt(0, 112) : heightAt(0, 18));
    const pavingHeight = paving();
    const before = positions.array.slice();
    view.update(true, at, 1, site, [site.id], 0.49);
    const moving = positions.array.slice();
    expect(moving.some((value, i) => i % 3 !== 1 && Math.abs(value - before[i]!) > 1)).toBe(true);
    expect(moving.some((value, i) => i % 3 === 1 && value - before[i]! > 1)).toBe(true);
    view.update(true, at, 1, site, [site.id], 0);
    expect(positions.array.every((v, i) => v === moving[i])).toBe(true);
    view.update(true, at, 1, site, [site.id], 2.5);
    const settled = positions.array.slice();
    expect(settled.every(Number.isFinite)).toBe(true);
    expect(settled.some((v, i) => i % 3 !== 1 && Math.abs(v - before[i]!) > 6)).toBe(true);
    let inside = 0,
      moved = 0,
      highest = 0;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      if (Math.abs(x - before[3 * i]!) + Math.abs(z - before[3 * i + 2]!) < 0.0001) continue;
      moved++;
      if (Math.abs(x) < site.size[0] / 2 && Math.abs(z) < site.size[2] / 2) inside++;
      highest = Math.max(y, highest);
    }
    expect(highest).toBeLessThan(site.size[1] / 2);
    expect(inside / moved).toBeGreaterThan(0.12);
    expect(colours.array.some((v, i) => v < originalColours[i]! * 0.7)).toBe(true);
    expect(roof()).toBeLessThan(site.size[1] * 0.6);
    expect(neighbour()).toBeLessThan(roofHeight);
    expect(paving()).toBeCloseTo(pavingHeight);
    expect(source.getAttribute('position').array.every((v, i) => v === original[i])).toBe(true);
    const writes = vi.spyOn(positions, 'setXYZ');
    view.update(true, at, 1, site, [site.id], 1);
    const saved = new Map([['target:' + site.id, { ...at, radius: 10, power: 1, full: true }]]);
    view.update(true, at, 0, null, [site.id], 0.1, 0, 1, saved);
    expect(writes).not.toHaveBeenCalled();
    expect(building.geometry).toBe(broken);

    view.update(true, site, 0, null, []);
    expect(building.geometry).toBe(source);
    view.update(true, at, 1, site, [], 0.49);
    expect(building.geometry).toBe(broken);
    expect(positions.array.every((v, i) => v === moving[i])).toBe(true);
    view.update(true, site, 0, null, []);
    expect(building.geometry).toBe(source);
    view.update(true, site, 0, null, [site.id], 0, 0, 1, saved);
    expect(positions.array.every((v, i) => v === settled[i])).toBe(true);
    view.update(true, { ...site, z: site.z + 3000 }, 0, null, [site.id]);
    expect(building.visible).toBe(false);
    const release = vi.spyOn(broken, 'dispose');
    view.dispose();
    expect(release).toHaveBeenCalledOnce();
  },
);

it('keeps cleared props and missing models hidden without removing either road', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValue(new Promise(() => {}));
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  for (const site of targets) {
    if (site.model === 'Safehouse' || site.model === 'Command') {
      expect(scene.getObjectByName('course-prop-' + site.id)).toBeUndefined();
      continue;
    }
    view.update(true, site, 0, null, [site.id]);
    expect(mesh(scene, 'course-prop-' + site.id).visible).toBe(false);
    if (site.road) expect(mesh(scene, 'course-road-' + site.id).visible).toBe(true);
    view.update(true, site, 0, null, [28]);
    expect(mesh(scene, 'course-prop-' + site.id).visible).toBe(true);
  }
  view.dispose();
});

it('resumes a late-arriving building at the current effect time', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const site = buildings[0]!;
  view.update(true, site, 0, site, [], 0.45);
  const prop = mesh(scene, 'course-prop-' + site.id);
  expect(prop.visible).toBe(false);
  await Promise.resolve();
  view.update(true, site, 0, site, [], 0.05);
  expect(prop.visible).toBe(true);
  const saved = prop.geometry.getAttribute('position').array.slice();
  view.update(true, site, 0, null, []);
  view.update(true, site, 0, site, [], 0.5);
  expect(prop.geometry.getAttribute('position').array.every((v, i) => v === saved[i])).toBe(true);
  view.dispose();
});

it('prepares visible buildings incrementally, pausing offscreen and discarding unfinished work', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const site = buildings[0]!;
  const source = mesh(gltf.scene, site.model).geometry;
  const index = source.index!;
  const reads = vi.spyOn(index, 'getX');
  view.update(true, site, 0, null, [], 0.01);
  await Promise.resolve();
  view.update(true, site, 0, null, [], 0.01);
  const batch = reads.mock.calls.length;
  expect(batch).toBeGreaterThan(0);
  expect(batch).toBeLessThan(index.count / 4);
  view.update(true, site, 0, null, [], 0);
  view.update(true, { ...site, z: site.z + 3000 }, 0, null, [], 0.01);
  view.update(false, site, 0, null, [], 0.01);
  expect(reads).toHaveBeenCalledTimes(batch);
  view.update(true, site, 0, null, [], 0.01);
  expect(reads).toHaveBeenCalledTimes(2 * batch);
  expect(mesh(scene, 'course-prop-' + site.id).geometry).toBe(source);
  view.dispose();
  view.update(true, site, 0, site, [], 0.1);
  expect(reads).toHaveBeenCalledTimes(2 * batch);
});

it('uses the prepared geometry on contact and restarts the wave at a new contact location', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const site = buildings[0]!;
  const source = mesh(gltf.scene, site.model).geometry;
  view.update(true, site, 0, null, [], 0.01);
  await Promise.resolve();
  for (let i = 0; i < 40; i++) view.update(true, site, 0, null, [], 0.01);
  const prop = mesh(scene, 'course-prop-' + site.id);
  expect(prop.geometry).toBe(source);
  const reads = vi.spyOn(source.index!, 'getX');
  view.update(true, site, 0, site, [], 0.1);
  expect(reads.mock.calls.length).toBe(0);
  const first = prop.geometry.getAttribute('position').array.slice();
  view.update(true, site, 0, null, [], 0.01);
  view.update(true, { ...site, x: site.x - 17 }, 0, site, [], 0.1);
  expect(prop.geometry.getAttribute('position').array.some((v, i) => v !== first[i])).toBe(true);
  view.dispose();
});

function roadHeight(road: Mesh, x: number, z: number) {
  const down = new Raycaster(new Vector3(x, 2000, z), new Vector3(0, -1, 0));
  return down.intersectObject(road)[0]?.point.y;
}

it('brings the truck approach up to the original gate without closing the strip', () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValue(new Promise(() => {}));
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const gate = buildings.find((b) => b.model === 'Barracks')!;
  view.update(true, gate, 0, null);
  const roads = trucks.map((t) => mesh(scene, 'course-road-' + t.id));
  for (const [index, road] of roads.entries()) {
    expect(road.visible).toBe(true);
    expect(mesh(scene, 'course-prop-' + trucks[index]!.id).visible).toBe(true);
    road.updateMatrixWorld();
    const side = index === 0 ? -1 : 1;
    for (const dz of [135, 312]) {
      expect(roadHeight(road, gate.x + side * 0.004, gate.z + dz)).toBeCloseTo(gate.y + 0.12, 2);
      expect(roadHeight(road, gate.x - side * 0.004, gate.z + dz)).toBeUndefined();
    }
    for (const dx of [0.05, 3, 5.95]) {
      expect(roadHeight(road, gate.x + side * dx, gate.z + 36.1)).toBeCloseTo(gate.y + 0.12, 2);
    }
    expect(roadHeight(road, gate.x + side * 6.1, gate.z + 36.1)).toBeUndefined();
    expect(roadHeight(road, gate.x - side * 3, gate.z + 36.1)).toBeUndefined();
    expect(roadHeight(road, gate.x + side * 3, gate.z + 35)).toBeUndefined();
  }
  expect(roads).toHaveLength(1);
  const map = (roads[0]!.material as MeshStandardMaterial).map!;
  expect(map.generateMipmaps).toBe(true);
  const cleanup = vi.spyOn(map, 'dispose');
  view.dispose();
  expect(cleanup).toHaveBeenCalledOnce();
});

it('keeps moving trucks on sloping roads and culls vehicles separately from roads', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const heightAt = (x: number, z: number) => 42 + 0.06 * x - 0.015 * z;
  const hill = attachTruckRoutes(
    landmarks.map((t) => ({ ...t, y: heightAt(t.x, t.z) })),
    heightAt,
  );
  const view = createCourseView(scene, hill);
  view.update(true, first, 0, null);
  await Promise.resolve();
  for (const truck of hill.filter((t) => t.route)) {
    const road = mesh(scene, 'course-road-' + truck.id);
    const vehicle = mesh(scene, 'course-prop-' + truck.id);
    expect(road.geometry.index).not.toBeNull();
    expect(road.geometry.getAttribute('uv').count).toBe(road.geometry.getAttribute('position').count);
    road.updateMatrixWorld();
    for (const fraction of [0, 0.125, 0.25, 0.5, 0.75, 0.99, 1]) {
      const time = 120 * fraction;
      const p = targetPose(truck, time);
      if (time) expect(p).not.toEqual(targetPose(truck, 0));
      view.update(true, p, time, null);
      expect(road.visible).toBe(true);
      expect(vehicle.visible).toBe(true);
      expect(roadHeight(road, p.x, p.z)).toBeCloseTo(p.y + 0.12, 2);
      expect(vehicle.position.y).toBeCloseTo(p.y + 0.12);
      const direction = vehicle.getWorldDirection(new Vector3());
      expect(direction.y).toBeCloseTo(-Math.sin(p.pitch));
      expect(direction.x).toBeCloseTo(Math.sin(p.yaw) * Math.cos(p.pitch));
      expect(direction.z).toBeCloseTo(Math.cos(p.yaw) * Math.cos(p.pitch));
    }
    const gate = truck.route!.rows.at(-1)!;
    view.update(true, { ...gate, z: gate.z - 1800 }, 0, null);
    expect(road.visible).toBe(true);
    expect(vehicle.visible).toBe(false);
    view.update(true, { x: 50000, y: 0, z: 50000 }, 0, null);
    expect(road.visible).toBe(false);
  }
  view.dispose();
});

it('keeps the road on the terrain across grid edges and diagonals without long closing triangles', () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValue(new Promise(() => {}));
  const scene = new Scene();
  const wave = (x: number) => Math.abs(x / 400 - Math.floor(x / 400) - 0.5) * 110;
  const groundHeightAt = (x: number, z: number) => wave(x) + wave(z) + wave(x - z);
  const terrain = { cellSizeM: 100, groundHeightAt };
  const routes = attachTruckRoutes(landmarks, groundHeightAt);
  const sites = routes.map((t) => (t.route ? { ...t, route: { ...t.route, terrain } } : t));
  const view = createCourseView(scene, sites);
  view.update(true, first, 0, null);
  for (const t of sites.filter((t) => t.route)) {
    const road = mesh(scene, 'course-road-' + t.id);
    const pos = road.geometry.getAttribute('position'),
      index = road.geometry.index!;
    let maxError = 0,
      longest = 0;
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3();
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(pos, index.getX(i));
      b.fromBufferAttribute(pos, index.getX(i + 1));
      c.fromBufferAttribute(pos, index.getX(i + 2));
      longest = Math.max(longest, a.distanceTo(b), b.distanceTo(c), a.distanceTo(c));
      a.add(b).add(c).divideScalar(3).add(road.position);
      maxError = Math.max(maxError, Math.abs(a.y - groundHeightAt(a.x, a.z) - 0.12));
    }
    expect(maxError).toBeLessThan(0.002);
    expect(longest).toBeLessThan(35);
  }
  view.dispose();
});

it('loads on demand, shares artwork and follows elapsed time, impact and retry', async () => {
  const gltf = await asset();
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const truck = () => mesh(scene, 'course-prop-' + first.id);
  view.update(false, focus, 0, null);
  expect(load).not.toHaveBeenCalled();
  view.update(true, first, 0, null);
  expect(truck().visible).toBe(true);
  expect(truck().castShadow).toBe(false);
  const sign = truck().geometry;
  await Promise.resolve();
  view.update(true, first, 5, null);
  expect(truck().geometry).not.toBe(sign);
  expect(truck().castShadow).toBe(true);
  expect(load).toHaveBeenCalledExactlyOnceWith('/assets/models/course-01.glb');
  const intact = truck().geometry;
  const expected = targetPose(first, 5);
  expect(truck().position.x).toBeCloseTo(expected.x);
  expect(truck().position.z).toBeCloseTo(expected.z);
  expect(truck().rotation.y).toBeCloseTo(expected.yaw);
  expect(truck().visible).toBe(true);
  view.update(true, first, 5, first, [first.id], courseBurstFor(first.model).delay + 0.06);
  expect(truck().visible).toBe(true);
  expect(truck().geometry).not.toBe(intact);
  expect(mesh(scene, 'course-road-' + first.id).visible).toBe(true);
  view.update(false, first, 0, null);
  expect(scene.getObjectByName('distance-course')?.visible).toBe(false);
  view.update(true, first, 0, null);
  expect(truck().visible).toBe(true);
  const dispose = vi.spyOn(truck().geometry, 'dispose');
  view.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

it('retains fractured vehicles during the impact and hides collected ones on retry', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  view.update(true, focus, 0, null);
  await Promise.resolve();
  for (const site of targets.filter(
    (t) => t.model !== 'Command' && t.model !== 'Safehouse' && !courseBurstFor(t.model).masonry,
  )) {
    const prop = mesh(scene, 'course-prop-' + site.id);
    const intact = prop.geometry;
    const delay = courseBurstFor(site.model).delay;
    view.update(true, site, 0, site, [28, site.id], delay + 0.04);
    expect(prop.visible).toBe(true);
    view.update(true, site, 0, site, [28, site.id], 0);
    expect(prop.visible).toBe(true);
    view.update(true, site, 0, site, [28, site.id], 0.02);
    expect(prop.visible).toBe(true);
    expect(prop.geometry).not.toBe(intact);
    view.update(true, site, 0, null, [28, site.id], 0);
    expect(prop.visible).toBe(false);
    view.update(true, site, 0, null, [28], 0);
    expect(prop.visible).toBe(true);
    expect(prop.geometry).toBe(intact);
  }
  view.dispose();
});

it('releases a late model without resurrecting a disposed view', async () => {
  const gltf = await asset();
  const dispose = vi.spyOn(mesh(gltf.scene, 'Truck').geometry, 'dispose');
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  view.update(true, focus, 0, null);
  view.dispose();
  await Promise.resolve();
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

it('retains roads and fallback markers after a failed load without retrying every frame', async () => {
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('offline'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  view.update(true, first, 0, null);
  await Promise.resolve();
  await Promise.resolve();
  view.update(true, first, 1, null);
  expect(mesh(scene, 'course-road-' + first.id).visible).toBe(true);
  const placeholder = mesh(scene, 'course-prop-' + first.id);
  expect(placeholder.visible).toBe(true);
  placeholder.updateMatrixWorld();
  const down = new Raycaster(placeholder.position.clone().add(new Vector3(0, 10, 0)), new Vector3(0, -1, 0));
  expect(down.intersectObject(placeholder)).toHaveLength(0);
  down.ray.origin.set(0.375, 10, 0.475).applyMatrix4(placeholder.matrixWorld);
  expect(down.intersectObject(placeholder).length).toBeGreaterThan(0);
  const colour = placeholder.geometry.getAttribute('color');
  for (let i = 0; i < colour.count; i++) {
    const rgb = [colour.getX(i), colour.getY(i), colour.getZ(i)];
    expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.2);
  }
  expect(load).toHaveBeenCalledOnce();
  view.dispose();
});

it('shows temporary damage at a second objective without clearing it, including a direct miss', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const objective = targets.find((t) => t.id === 1)!;
  const other = { ...first, route: undefined, x: objective.x + 40, z: objective.z - 29, y: objective.y };
  const scene = new Scene(),
    view = createCourseView(scene, [objective, other]);
  view.update(true, objective, 0, null);
  await Promise.resolve();
  const truck = mesh(scene, 'course-prop-' + other.id);
  const intact = truck.geometry;
  view.update(true, objective, 0, objective, [1], 0.6, 70);
  expect(truck.visible).toBe(true);
  expect(truck.geometry).not.toBe(intact);
  view.update(true, objective, 0, null, [1]);
  expect(truck.geometry).toBe(intact);
  expect(truck.visible).toBe(true);
  view.update(true, other, 0, null, [], 0.6, 10);
  expect(truck.visible).toBe(true);
  expect(truck.geometry).not.toBe(intact);
  expect(mesh(scene, 'course-prop-1').visible).toBe(true);
  view.update(true, other, 0, null);
  expect(truck.geometry).toBe(intact);
  expect(truck.visible).toBe(true);
  view.dispose();
});

it.each([2, 4])('spreads column breakup from tank index %i and repeats it after a seek', async (index) => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const column = targets.find((t) => t.id === 42)!;
  const view = createCourseView(scene, [column]);
  onTestFinished(() => view.dispose());
  const time = 6;
  const tank = coursePieces([column])[index]!;
  const hit = { ...tank, ...targetPose(tank, time) };
  const restore = () => view.update(true, hit, time, null, [28]);
  restore();
  await Promise.resolve();
  const tanks = scene.getObjectsByProperty('name', 'course-prop-42') as Mesh[];
  const positions = () => tanks.map((m) => m.geometry.getAttribute('position').array);
  const snapshot = () => positions().map((p) => p.slice());
  const advance = (dt: number) => view.update(true, hit, time, hit, [28], dt, 12, 1);
  advance(0);
  const initial = snapshot();
  const changed = () => positions().map((p, i) => p.some((x, j) => x !== initial[i]![j]));
  const delay = courseBurstFor('Tank').delay;
  advance(delay + 0.1);
  expect(changed()).toEqual(tanks.map((_, i) => i === index));
  advance(0.16);
  expect(changed()).toEqual(tanks.map((_, i) => Math.abs(i - index) <= 1));
  const early = snapshot();
  if (index === 2) expect(early[1]!.some((x, j) => x !== early[3]![j])).toBe(true);
  advance(0.6);
  expect(changed()).toEqual([true, true, true, true, true]);
  restore();
  advance(delay + 0.26);
  advance(0);
  expect(positions().every((p, i) => p.every((x, j) => x === early[i]![j]))).toBe(true);
});

it('only sends out the five-tank column once Stonecross falls', async () => {
  const gltf = await asset();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
  const scene = new Scene();
  const view = createCourseView(scene, targets);
  const column = targets.find((t) => t.id === 42)!;
  view.update(true, column, 0, null, []);
  await Promise.resolve();
  const visible = () => scene.getObjectsByProperty('name', 'course-prop-42').filter((t) => t.visible);
  expect(visible()).toHaveLength(0);
  view.update(true, column, 2, null, [28]);
  expect(visible()).toHaveLength(5);
  expect(new Set(visible().map((p) => p.position.z)).size).toBe(5);
  view.update(true, column, 5, null, [28, 42]);
  expect(visible()).toHaveLength(0);
  view.dispose();
});
