import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import { COURSE_PAD_Z, TARGETS, type CourseTarget } from '@/config/target-course';
import { citySites, CITY_BOXES } from '@/config/city-sites';
import { DistanceCamera } from './distance-camera';
import { frameReplayImpact } from './replay-impact';

const flat = () => 10;
const incoming = new Vector3(0, -10, -1);
const target = (id: number): CourseTarget => ({
  ...TARGETS.find((t) => t.id === id)!,
  x: 12,
  y: 10,
  z: 32,
  range: 100,
});
const direct = TARGETS.filter(
  (t) => ['Hangar', 'Headquarters', 'Radar'].includes(t.model) || t.briefing === 'CityHQ',
);

it('keeps the eye outside even an oversized burst at the small radar site', () => {
  const camera = new PerspectiveCamera(60, 16 / 9);
  const t = target(2);
  const hit = new Vector3(t.x, t.y, t.z);
  new DistanceCamera(camera, flat).impact(hit, 180, 0, t);
  expect(camera.position.distanceTo(hit)).toBeGreaterThan(135);
});

it('looks through a gap between towers in both authored CityHQ districts', () => {
  const targets = direct
    .filter((t) => t.briefing === 'CityHQ')
    .map((t) => ({ ...target(t.id), x: t.east, z: COURSE_PAD_Z - t.north }));
  const cities = citySites({
    source: 'authored',
    halfExtent: 20000,
    seaLevel: 0,
    groundHeightAt: flat,
    targets,
  });
  for (const t of targets) {
    const district = cities.find((c) => t.name.startsWith(c.name))!;
    const camera = new PerspectiveCamera(60, 16 / 9);
    const base = new Vector3(t.x, t.y, t.z);
    new DistanceCamera(camera, flat).impact(base, 240, 0, t);
    const ray = new Ray(camera.position, base.clone().sub(camera.position).normalize());
    for (const b of district.objects) {
      const size = CITY_BOXES[b.model];
      if (!size || size[1] < 10 || (b.x === t.x && b.z === t.z)) continue;
      const box = new Box3().setFromCenterAndSize(
        new Vector3(b.x, b.y + size[1] / 2, b.z),
        new Vector3(...size),
      );
      const obstruction = ray.intersectBox(box, new Vector3());
      if (obstruction)
        expect(obstruction.distanceTo(camera.position)).toBeGreaterThan(base.distanceTo(camera.position));
    }
  }
});

it.each(direct)('holds $name in frame in live and seekable chase views', ({ id }) => {
  const t = target(id);
  const [w, h, d] = t.size;
  const hit = new Vector3(t.x + w / 2, t.y + h, t.z + d / 2);
  const span = Math.max(w, h * 1.4);
  for (const aspect of [390 / 844, 16 / 9]) {
    const camera = new PerspectiveCamera(65, aspect, 0.1, 5000);
    const view = new DistanceCamera(camera, flat, { matches: false });
    view.impact(hit, span, 0, t);
    const start = camera.position.clone();
    expect(Math.abs(start.x - t.x)).toBeGreaterThan(w * 0.5);
    if (t.model === 'Hangar') expect(start.z).toBeGreaterThan(t.z + d);
    for (const age of [0.7, 2.8]) {
      view.impact(hit, span, age, t);
      camera.updateMatrixWorld();
      if (age === 0.7) expect(camera.position).toEqual(start);
      else expect(camera.position.distanceTo(hit)).toBeGreaterThan(start.distanceTo(hit));
      for (const x of [-w / 2, w / 2])
        for (const y of [0, h])
          for (const z of [-d / 2, d / 2]) {
            const projected = new Vector3(t.x + x, t.y + y, t.z + z).project(camera);
            expect(Math.max(Math.abs(projected.x), Math.abs(projected.y))).toBeLessThan(0.95);
          }
      const live = camera.matrixWorld.clone();
      frameReplayImpact(camera, hit, incoming, span, age, 'chase', flat, false, false, t);
      camera.updateMatrixWorld();
      expect(camera.matrixWorld).toEqual(live);
    }
  }
});

it('preserves manual replay angles, airborne shots and ordinary command posts', () => {
  const point = new Vector3(12, 25, 32);
  const pose = (angle: 'profile' | 'orbit' | 'wide' | 'chase', t?: CourseTarget, air = false) => {
    const camera = new PerspectiveCamera();
    frameReplayImpact(camera, point, incoming, 50, 0.5, angle, flat, false, air, t);
    camera.updateMatrixWorld();
    return camera.matrixWorld;
  };
  for (const angle of ['profile', 'wide', 'orbit'] as const)
    expect(pose(angle, target(7))).toEqual(pose(angle));
  expect(pose('chase', target(12))).toEqual(pose('chase'));
  expect(pose('chase', target(2), true)).toEqual(pose('chase', undefined, true));
});

it('holds steady in reduced motion and clears an intervening ridge', () => {
  const camera = new PerspectiveCamera();
  const t = target(7);
  const view = new DistanceCamera(camera, (_, z) => (z > t.z + 35 ? 45 : 10), { matches: true });
  const hit = new Vector3(t.x, t.y, t.z);
  view.impact(hit, 78, 0, t);
  const start = camera.position.clone();
  view.impact(hit, 78, 3, t);
  expect(camera.position).toEqual(start);
  expect(camera.position.y).toBeGreaterThan(45);
});
