import { PerspectiveCamera, Vector3 } from 'three';
import { CAMERAS, type CameraChoice } from '@/config/flight-options';
import { frameReplayImpact } from './replay-impact';
import { treeClearance } from '../environment/tree-clearance';

const point = new Vector3(10, 3, 20);
const incoming = new Vector3(0, -5, 10);
const flat = () => 3;

it.each(CAMERAS)('keeps the blast and foreground rubble in the %s shot', (angle) => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const camera = new PerspectiveCamera(60, aspect, 0.1, 5000);
    for (const size of [18, 160]) {
      for (const age of [0, 0.8, 3]) {
        const hit = point.clone().setY(point.y + (size === 18 ? 0 : size * 0.68));
        frameReplayImpact(camera, hit, incoming, size, age, angle, flat, false);
        camera.updateMatrixWorld();
        const crown = hit.clone().add(new Vector3(0, size * (size === 18 ? 0.72 : 0.18), 0));
        expect(Math.abs(crown.project(camera).y)).toBeLessThan(0.98);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          const edge = new Vector3(Math.sin(a), 0, Math.cos(a));
          edge
            .multiplyScalar(0.4 * size)
            .add(point)
            .project(camera);
          expect(Math.max(Math.abs(edge.x), Math.abs(edge.y))).toBeLessThan(0.98);
        }
      }
    }
  }
});

it('leaves room above a rooftop hit for the opening fireball and below it for rubble', () => {
  const camera = new PerspectiveCamera(60, 1.5);
  for (const fraction of [0, 0.52, 0.68]) {
    const hit = point.clone().setY(point.y + fraction * 50);
    frameReplayImpact(camera, hit, incoming, 50, 0.23, 'orbit', flat, false);
    camera.updateMatrixWorld();
    const top = hit.clone().add(new Vector3(0, 25, 0));
    expect(top.project(camera).y).toBeLessThan(0.93);
    expect(point.clone().project(camera).y).toBeGreaterThan(-0.52);
  }
});

it('clears the foreground canopy but preserves the ground at the impact site', () => {
  const camera = new PerspectiveCamera();
  frameReplayImpact(camera, point, incoming, 30, 0.1, 'orbit', flat, false);
  const clearance = treeClearance(camera);
  const middle = point.clone().lerp(camera.position, 0.5);
  const center = new Vector3(clearance.x, clearance.y, clearance.z);
  expect(center.distanceToSquared(middle)).toBeLessThan(clearance.w);
  expect(center.distanceTo(point)).toBeGreaterThan(Math.sqrt(clearance.w) + 1);
});

it('frames the burst itself during a high-altitude interception', () => {
  const camera = new PerspectiveCamera(60, 16 / 9);
  const high = point.clone().setY(1900);
  frameReplayImpact(camera, high, incoming, 18, 0.3, 'orbit', flat, false, true);
  camera.updateMatrixWorld();
  expect(camera.position.distanceTo(high)).toBeLessThan(40);
  expect(Math.abs(high.clone().project(camera).y)).toBeLessThan(0.5);
});

it('respects the incoming course, side view, wider view and orbit', () => {
  const camera = new PerspectiveCamera();
  function eye(angle: CameraChoice, age = 0) {
    frameReplayImpact(camera, point, incoming, 18, age, angle, flat, false);
    return camera.position.clone().sub(point);
  }
  expect(eye('chase').z).toBeLessThan(0);
  expect(eye('profile').x).toBeLessThan(0);
  expect(eye('wide').length()).toBeGreaterThan(eye('chase').length());
  const start = eye('orbit');
  const end = eye('orbit', 3);
  expect(end.y).toBeGreaterThan(start.y);
  expect(end.length()).toBeGreaterThan(start.length());
  expect(start.setY(0).angleTo(end.setY(0))).toBeGreaterThan(0.4);
});

it('reconstructs a seek exactly and holds still with reduced motion on vertical strikes', () => {
  const camera = new PerspectiveCamera();
  const pose = (time: number, reduced: boolean) => {
    frameReplayImpact(camera, point, new Vector3(0, -1, 0), 0, time, 'orbit', flat, reduced);
    camera.updateMatrixWorld();
    return camera.matrixWorld.clone();
  };
  const middle = pose(1.3, false);
  expect(pose(0, true)).toEqual(pose(5, true));
  expect(pose(1.3, false)).toEqual(middle);
  expect(camera.position.distanceTo(point)).toBeGreaterThan(18);
});

it('clears the ground at the eye and a ridge halfway to the impact', () => {
  const camera = new PerspectiveCamera();
  const ridge = (x: number, z: number) => (z < 0 ? 12 : z < 12 ? 18 : 3);
  frameReplayImpact(camera, point, incoming, 18, 0, 'chase', ridge, false);
  const eye = camera.position;
  expect(eye.y).toBeGreaterThan(ridge(eye.x, eye.z));
  expect(eye.clone().lerp(point, 0.5).y).toBeGreaterThan(18);
});
