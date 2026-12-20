import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { DRONE_AIRFRAMES } from '@/config/drone-airframes';
import { flightView } from './flight-views';

const pose = {
  position: new Vector3(0, 0.12, 0),
  orientation: new Quaternion(),
  velocity: new Vector3(),
};

it('retains the Chapter 1 profile camera offset', () => {
  const camera = new PerspectiveCamera(60, 16 / 9);
  flightView(camera, pose, 'profile', 0, () => 0, 9);
  expect(camera.position).toEqual(new Vector3(-15, 2.12, 3));
});

it.each([16 / 9, 390 / 844])('frames metric aircraft in every view at aspect %f', (aspect) => {
  const camera = new PerspectiveCamera(60, aspect, 0.5, 20000);
  for (const aircraft of DRONE_AIRFRAMES) {
    for (const mode of ['profile', 'orbit', 'wide', 'chase'] as const) {
      flightView(camera, pose, mode, 0, () => 0, aircraft);
      camera.updateMatrixWorld();
      expect(camera.position.y).toBeGreaterThan(0);
      let extent = 0;
      for (const x of [-0.5, 0.5]) {
        for (const z of [-0.5, 0.5]) {
          const p = new Vector3(aircraft.span * x, 0, aircraft.length * z).add(pose.position).project(camera);
          expect(Math.abs(p.z)).toBeLessThan(1);
          extent = Math.max(extent, Math.abs(p.x), Math.abs(p.y));
        }
      }
      expect(extent).toBeLessThan(0.96);
      expect(extent).toBeGreaterThan(0.1);
    }
  }
});

it('keeps the FPV beyond the near plane when chasing a vertical climb from the pad', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.5, 20000);
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  flightView(camera, { ...pose, orientation }, 'chase', 0, () => 0, DRONE_AIRFRAMES[0]);
  expect(camera.position.distanceTo(pose.position)).toBeGreaterThan(camera.near + 0.2);
});

it('moves close enough to follow the released payload', () => {
  const camera = new PerspectiveCamera(60, 16 / 9);
  flightView(camera, pose, 'profile', 0, () => 0, { span: 20.1, length: 11 }, true);
  expect(camera.position.distanceTo(pose.position)).toBeGreaterThan(2);
  expect(camera.position.distanceTo(pose.position)).toBeLessThan(6);
});
