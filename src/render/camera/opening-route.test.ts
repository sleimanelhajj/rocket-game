import { PerspectiveCamera, Vector3 } from 'three';
import { routeCamera, ROUTE_SECONDS } from './opening-route';

const destination = new Vector3(0, 100, -4000);
const pad = new Vector3(0, 50, 26000);
const ground = (x: number, z: number) => (z > 4000 && z < 6000 ? 500 : 40);
it.each([0.48, 1, 1.33, 1.8])(
  'pulls back over the terrain to the exact launch shot at aspect %s',
  (aspect) => {
    const camera = new PerspectiveCamera(50, aspect);
    const launch = new PerspectiveCamera(50, aspect);
    launch.position.set(-5, 54, 26019);
    launch.lookAt(pad);
    const route = routeCamera(destination, pad, ground);
    expect(route(camera, launch, 3).remaining).toBeGreaterThan(15000);
    expect(route(camera, launch, 3).remaining).toBeLessThan(19000);
    let distance = Infinity;
    for (let i = 0; i <= 240; i++) {
      const frame = route(camera, launch, (i * ROUTE_SECONDS) / 240);
      if (!i) {
        expect(frame.remaining).toBe(30000);
        const projected = destination.clone().project(camera);
        expect(Math.abs(projected.x)).toBeLessThan(0.1);
        for (const x of [-39, 39])
          for (const z of [-24, 24]) {
            const corner = destination
              .clone()
              .add(new Vector3(x, 0, z))
              .project(camera);
            expect(Math.abs(corner.x)).toBeLessThan(1);
          }
        expect(Math.abs(projected.y)).toBeLessThan(0.5);
      }
      expect(frame.remaining).toBeLessThanOrEqual(distance);
      expect(camera.position.y).toBeGreaterThan(ground(camera.position.x, camera.position.z));
      distance = frame.remaining;
    }
    expect(distance).toBe(0);
    expect(camera.position.distanceTo(launch.position)).toBeLessThan(0.001);
    expect(camera.quaternion.angleTo(launch.quaternion)).toBeLessThan(0.00001);
    expect(camera.fov).toBe(launch.fov);
  },
);
