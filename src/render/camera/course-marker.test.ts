import { PerspectiveCamera } from 'three/webgpu';
import { TARGETS } from '@/config/target-course';
import { projectMarker } from './course-marker';
import { attachTruckRoutes } from '@/sim/world/course-roads';
import { targetPose } from '@/sim/world/target-course';

it('follows the moving truck throughout the flight', () => {
  const targets = TARGETS.map((t) => ({ ...t, x: t.east, z: -t.north, y: 0, range: 0 }));
  const moving = attachTruckRoutes(targets, (x) => x * 0.12).find((t) => t.road)!;
  const seconds = 120;
  const p = targetPose(moving, seconds);
  expect(p).not.toEqual(targetPose(moving, 0));
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  camera.position.set(p.x, p.y + moving.size[1] / 2, p.z + 100);
  expect(projectMarker(camera, moving, seconds, camera.position)).toMatchObject({
    distance: 100,
    direction: null,
  });
  expect(projectMarker(camera, moving, seconds, camera.position).y).toBeCloseTo(50, 4);
});

it('projects the actual marker and shows offscreen and behind-camera arrows', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 100);
  const site = TARGETS[0]!;
  const t = { ...site, x: 0, y: -site.size[1] / 2, z: -5000, range: 5000 };
  const centre = projectMarker(camera, t, 0, camera.position);
  expect(centre.x).toBeCloseTo(50);
  expect(centre.y).toBeCloseTo(50);
  expect(centre.direction).toBeNull();
  expect(centre.distance).toBe(5000);
  const right = projectMarker(camera, { ...t, x: 5000, z: -10 }, 0, camera.position);
  expect(right.x).toBeGreaterThan(80);
  expect(right.x).toBeLessThan(100);
  expect(right.direction).toBeCloseTo(0);
  const behind = projectMarker(camera, { ...t, z: 500 }, 0, camera.position);
  expect(behind.direction).not.toBeNull();
  expect(Number.isFinite(behind.y)).toBe(true);
  camera.rotateY(Math.PI);
  expect(projectMarker(camera, { ...t, z: 500 }, 0, camera.position).direction).toBeNull();
});
