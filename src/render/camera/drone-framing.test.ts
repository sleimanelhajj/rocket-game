import { PerspectiveCamera, Quaternion, Vector3, Euler, Mesh } from 'three/webgpu';
import { readArtwork } from '../missile/asset-fixture';
import { droneAirframe } from '@/config/drone-airframes';
import { DistanceCamera } from './distance-camera';
import { frameDrone } from './drone-framing';

const flat = () => 0;
function setup(aspect: number, vehicle: number, age: number) {
  const camera = new PerspectiveCamera(60, aspect, 0.5, 20000);
  const { groundHeight } = droneAirframe(vehicle);
  const position = new Vector3(50, age ? 200 : groundHeight, 72);
  const pose = { position, orientation: new Quaternion(), velocity: new Vector3(0, 0, 110) };
  new DistanceCamera(camera, flat).update(pose, pose, age, 1 / 60);
  camera.updateMatrixWorld();
  return { camera, position };
}

it.each([16 / 9, 390 / 844])('keeps each drone prominent through pad and chase at aspect %f', (aspect) => {
  for (let vehicle = 0; vehicle < 6; vehicle++) {
    for (const age of [0, 0.6, 2]) {
      const { camera, position } = setup(aspect, vehicle, age);
      const { span, length } = droneAirframe(vehicle);
      const orientation = camera.quaternion.clone();
      const fov = camera.fov;
      const original = position.clone().project(camera);
      frameDrone(camera, position, vehicle, false, flat, 0, new Quaternion());
      camera.updateMatrixWorld();
      const project = (x: number, z = 0) => new Vector3(x, 0, z).add(position).project(camera);
      expect(camera.fov).toBe(fov);
      expect(camera.quaternion.equals(orientation)).toBe(true);
      if (!age) expect(project(0).y).toBeCloseTo(original.y);
      const width = Math.abs(project(span / 2).x - project(-span / 2).x) / 2;
      expect(width).toBeGreaterThan(0.18);
      expect(width).toBeLessThan(0.56);
      expect(project(0, -length / 2).z).toBeGreaterThan(-1);
      expect(Math.abs(project(0, -length / 2).y)).toBeLessThan(1);
      expect(camera.position.y).toBeGreaterThan(0);
    }
  }
});

it('keeps the subject framed over rising ground', () => {
  const { camera, position } = setup(16 / 9, 5, 2);
  const center = position.clone().project(camera);
  frameDrone(camera, position, 5, false, () => 212);
  camera.updateMatrixWorld();
  expect(camera.position.y).toBeGreaterThan(212);
  expect(position.clone().project(camera).y).toBeCloseTo(center.y);
});

it('closes smoothly on the released payload', () => {
  const range = (age?: number) => {
    const { camera, position } = setup(16 / 9, 2, 2);
    frameDrone(camera, position, 2, age !== undefined, flat, age);
    return position.distanceTo(camera.position);
  };
  expect(range(0)).toBeCloseTo(range());
  expect(range(0.2)).toBeLessThan(range());
  expect(range(0.2)).toBeGreaterThan(range(1));
  expect(range(1)).toBeGreaterThan(2);
  expect(range(1)).toBeLessThan(6);
});

it('keeps the angled rail aircraft inside the vertical frame', () => {
  const { camera, position } = setup(16 / 9, 1, 0);
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.2);
  frameDrone(camera, position, 1, false, flat, 0, orientation);
  camera.updateMatrixWorld();
  for (const sign of [-1, 1]) {
    const end = new Vector3(0, 0, (sign * droneAirframe(1).length) / 2).applyQuaternion(orientation);
    expect(Math.abs(end.add(position).project(camera).y)).toBeLessThan(0.91);
  }
});

it('keeps banked wingtips visible on a wide screen', () => {
  const { camera, position } = setup(21 / 9, 2, 2);
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 1.1);
  frameDrone(camera, position, 2, false, flat, 0, orientation);
  camera.updateMatrixWorld();
  for (const sign of [-1, 1]) {
    const tip = new Vector3((sign * droneAirframe(2).span) / 2, 0, 0).applyQuaternion(orientation);
    expect(Math.abs(tip.add(position).project(camera).y)).toBeLessThan(0.91);
  }
});

it('keeps actual aircraft and rear propellers clear of the HUD in the level chase and on the pad', async () => {
  const names = ['FPV', 'Shahed', 'Reaper', 'Kizilelma', 'X47B', 'Okhotnik'];
  const ships = await Promise.all(
    ['fleet', 'stealth'].map((n) => readArtwork('assets/models/desert-' + n + '.glb')),
  );
  for (const [vehicle, name] of names.entries()) {
    const model = ships[vehicle < 3 ? 0 : 1]!.scene.getObjectByName(name)!;
    for (const aspect of [16 / 9, 390 / 844])
      for (const ageS of [0, 3]) {
        const { groundHeight } = droneAirframe(vehicle);
        const position = new Vector3(0, ageS ? 120 : groundHeight + 0.15, 0);
        const orientation = new Quaternion().setFromEuler(
          new Euler(vehicle === 1 ? -0.47 : 0, Math.PI, 0, 'YXZ'),
        );
        const pose = {
          position,
          orientation,
          ageS,
          velocity: new Vector3(0, 0, 1).applyQuaternion(orientation).multiplyScalar(ageS ? 70 : 0),
        };
        const camera = new PerspectiveCamera(60, aspect, 0.3, 20000);
        new DistanceCamera(camera, flat).update(pose, pose, ageS, 1 / 60);
        frameDrone(camera, position, vehicle, false, flat, 0, orientation);
        camera.updateMatrixWorld();
        model.position.copy(position);
        model.quaternion.copy(orientation);
        model.rotateY(Math.PI);
        model.updateMatrixWorld();
        const p = new Vector3();
        let maxX = 0,
          maxY = -Infinity,
          minY = Infinity;
        model.traverse((part) => {
          if (!(part instanceof Mesh) || (ageS && part.name.startsWith('Gear'))) return;
          const vertices = part.geometry.getAttribute('position');
          for (let i = 0; i < vertices.count; i++) {
            p.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld).project(camera);
            maxX = Math.max(maxX, Math.abs(p.x));
            maxY = Math.max(maxY, p.y);
            minY = Math.min(minY, p.y);
          }
        });
        const label = name + ' ' + aspect + ' at ' + ageS + 's';
        expect.soft(maxX, label).toBeLessThan(aspect < 1 ? 0.89 : 0.68);
        expect.soft(maxY, label).toBeLessThan(ageS ? 0.8 : 0.72);
        expect.soft(minY, label).toBeGreaterThan(ageS ? -0.9 : -0.6);
      }
  }
});

it.each([1, 3, 4, 5])('reserves room for the swept-back tips of vehicle %i during a turn', (vehicle) => {
  const { camera, position } = setup(16 / 9, vehicle, 2);
  const { span, length } = droneAirframe(vehicle);
  const orientation = new Quaternion().setFromEuler(new Euler(0.12, -0.25, 0.95, 'YXZ'));
  frameDrone(camera, position, vehicle, false, flat, 0, orientation);
  camera.updateMatrixWorld();
  for (const sign of [-1, 1]) {
    const corner = new Vector3((sign * span) / 2, 0, -length * 0.46);
    corner.applyQuaternion(orientation).add(position).project(camera);
    expect(Math.abs(corner.y)).toBeLessThan(0.93);
  }
});
