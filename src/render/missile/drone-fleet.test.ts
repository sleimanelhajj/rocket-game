import { Box3, Mesh, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import { droneAirframe } from '@/config/drone-airframes';
import { readArtwork } from './asset-fixture';
import { inspectVehicle } from './fleet';
import { createDroneFleet, droneLength } from './drone-fleet';

vi.mock('../environment/packed-model', () => ({
  loadModel: (url: string) => readArtwork(url.slice(url.indexOf('assets/'))),
}));

const names = ['FPV', 'Shahed', 'Reaper', 'Kizilelma', 'X47B', 'Okhotnik'];
const snapshot = { position: new Vector3(), velocity: new Vector3(), orientation: new Quaternion(), ageS: 0 };
const state = { snapshot, visible: true, timeS: 2, engineOn: false, throttle: 0 };

it.each([21 / 9, 16 / 9, 4 / 3, 1, 0.99, 0.75, 0.62, 0.54, 390 / 844])(
  'fits every drone in the shared workshop at %f',
  async (aspect) => {
    const view = await createDroneFleet();
    const camera = new PerspectiveCamera(30, aspect, 0.1, 14000);
    const portrait = aspect < 1;
    const point = new Vector3();
    for (const [vehicle, name] of names.entries()) {
      for (const track of ['warhead', 'controls', null] as const)
        for (const time of [0, 0.45, 0.65, 0.8, 3, 9]) {
          const preview = { track, time } as const;
          view.update({ ...state, vehicle, preview });
          inspectVehicle(
            camera,
            view.object,
            vehicle,
            preview.track,
            time,
            false,
            portrait,
            droneLength(vehicle, portrait ? aspect : 0),
          );
          camera.setViewOffset(aspect, 1, portrait ? 0 : 0.22 * aspect, portrait ? 0.3 : 0, aspect, 1);
          camera.updateMatrixWorld();
          let extent = 0,
            depth = 0;
          view.object.getObjectByName(name)!.traverseVisible((part) => {
            if (!(part instanceof Mesh)) return;
            const vertices = part.geometry.getAttribute('position');
            for (let i = 0; i < vertices.count; i++) {
              point.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld).project(camera);
              depth = Math.max(depth, Math.abs(point.z));
              extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
            }
          });
          expect(extent, name).toBeGreaterThan(0);
          expect(extent, name).toBeLessThan(0.99);
          expect(depth, name).toBeLessThan(1);
        }
    }
    view.dispose();
  },
);

it('keeps metric scale and the supplied ground pose, with only the rail offset', async () => {
  const view = await createDroneFleet();
  for (const [vehicle, name] of names.entries()) {
    const config = droneAirframe(vehicle);
    const position = new Vector3(42, config.groundHeight, 36);
    view.update({ ...state, vehicle, snapshot: { ...snapshot, position } });
    const model = view.object.getObjectByName(name)!;
    expect(model.visible).toBe(true);
    expect(model.scale).toEqual(new Vector3(1, 1, 1));
    expect(model.getWorldDirection(new Vector3()).z).toBeCloseTo(-1);
    if (config.departure !== 'rail') expect(model.getWorldPosition(new Vector3())).toEqual(position);
    const contact = model.getObjectByName('Gear' + name) ?? model.getObjectByName('Shahed_1') ?? model;
    expect(new Box3().setFromObject(contact, true).min.y, name).toBeCloseTo(0, 2);
  }
  view.dispose();
});

it.each([2, 3, 4, 5])('retracts gear after rotation and supports seeking vehicle %i', async (vehicle) => {
  const view = await createDroneFleet();
  const frame = droneAirframe(vehicle);
  const gear = view.object.getObjectByName('Gear' + names[vehicle])!;
  const airborne = frame.rollSeconds + frame.rotationSeconds;
  const legs = ['Nose', 'Port', 'Starboard'].map((side) =>
    gear.getObjectByName(side + 'Leg' + names[vehicle])!,
  );
  const wheels = ['Nose', 'Port', 'Starboard'].map((side) =>
    gear.getObjectByName(side + 'Wheel' + names[vehicle])!,
  );
  const seek = (ageS: number) =>
    view.update({
      ...state,
      vehicle,
      replay: true,
      snapshot: { ...snapshot, ageS, position: new Vector3(0, 0, -4 * ageS ** 2) },
    });
  seek(frame.rollSeconds / 2);
  for (const wheel of wheels) expect(wheel.rotation.x).toBeLessThan(0);
  seek(airborne);
  expect(gear.visible).toBe(true);
  expect(gear.scale.y).toBe(1);
  seek(airborne + 0.75);
  expect(legs[0]!.rotation.x).toBeCloseTo(-Math.PI / 4);
  expect(legs[1]!.rotation.z).toBeCloseTo(-legs[2]!.rotation.z);
  expect(Math.abs(legs[1]!.rotation.z)).toBeCloseTo(Math.PI / 4);
  for (const wheel of wheels)
    expect(wheel.getWorldScale(new Vector3()).distanceTo(new Vector3(1, 1, 1))).toBeLessThan(1e-6);
  seek(airborne + 2);
  expect(gear.visible).toBe(false);
  seek(0);
  for (const leg of legs) expect(leg.quaternion.angleTo(new Quaternion())).toBeCloseTo(0);
  expect(gear.visible).toBe(true);
  expect(gear.scale.y).toBe(1);
  view.dispose();
});

it('holds the quad level through vertical rise then tips forward even on a climb', async () => {
  const view = await createDroneFleet();
  const fpv = view.object.getObjectByName('FPV')!;
  view.update({ ...state, engineOn: true, snapshot: { ...snapshot, ageS: 0.2 } });
  expect(fpv.getWorldDirection(new Vector3()).y).toBeCloseTo(0);
  const blur = [(fpv.getObjectByName('Rotor0 blur')! as Mesh).material].flat()[0]!;
  expect(blur.visible).toBe(true);
  view.update(state);
  expect(blur.visible).toBe(false);
  const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.8);
  view.update({ ...state, engineOn: true, snapshot: { ...snapshot, ageS: 2, orientation } });
  expect(fpv.getWorldDirection(new Vector3()).y).toBeGreaterThan(0.2);
  const tilt = (pitch: number) => {
    view.update({
      ...state,
      steering: { pitch, yaw: 0, roll: 0 },
      snapshot: { ...snapshot, ageS: 2, orientation },
    });
    return fpv.getWorldDirection(new Vector3()).y;
  };
  expect(tilt(1)).toBeLessThan(tilt(0));
  expect(tilt(-1)).toBeGreaterThan(tilt(0));
  expect(tilt(-1)).toBeLessThan(0.7);
  expect(view.object.getObjectByName('Rotor0')!.rotation.y).not.toBe(0);
  view.dispose();
});

it('limits launch fire to a short rail boost, with jet glow and spinning propellers', async () => {
  const view = await createDroneFleet();
  const flame = view.object.getObjectByName('exhaust_flame')!;
  view.update({ ...state, vehicle: 1, engineOn: true, snapshot: { ...snapshot, ageS: 0.1 } });
  expect(flame.visible).toBe(true);
  for (const [vehicle, name] of names.entries()) {
    view.update({ ...state, vehicle, engineOn: true, snapshot: { ...snapshot, ageS: 3 } });
    expect(flame.visible, name).toBe(false);
    if (vehicle >= 3) {
      const glow = view.object.getObjectByName(name + ' glow')! as Mesh;
      expect(glow.visible).toBe(true);
      const colors = glow.geometry.getAttribute('color');
      expect(colors.getW(0)).toBe(0);
      expect(colors.getW(colors.count - 1)).toBe(0);
      expect(colors.getW(Math.floor(colors.count / 2))).toBeGreaterThan(0);
      expect([glow.material].flat()[0]!.opacity).toBeLessThan(0.16);
    }
  }
  expect(view.object.getObjectByName('PropReaper')!.rotation.z).not.toBe(0);
  expect(view.object.getObjectByName('PropShahed')!.rotation.z).not.toBe(0);
  view.dispose();
});
it('seeks the MQ-9 handoff from snapshot state and releases shared geometry once', async () => {
  const view = await createDroneFleet();
  const pose = {
    ...snapshot,
    position: new Vector3(1, 2, 3),
    orientation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2),
    ageS: 5,
  };
  const frame = { ...state, vehicle: 2, snapshot: pose };
  view.update(frame);
  const reaper = view.object.getObjectByName('Reaper')!;
  const mounted = reaper.getObjectByName('Mounted payload')!;
  const missile = view.object.getObjectByName('Missile')!;
  const dispose = vi.spyOn((missile.children[0] as Mesh).geometry, 'dispose');
  expect(mounted.visible).toBe(true);
  expect(missile.visible).toBe(false);
  view.update({ ...frame, payloadReleased: true });
  expect(mounted.visible).toBe(false);
  expect(reaper.visible).toBe(false);
  expect(missile.visible).toBe(true);
  expect(missile.getWorldPosition(new Vector3())).toEqual(pose.position);
  const p = new Vector3(),
    d = new Vector3();
  view.exhaust(p, d);
  expect(d.x).toBeCloseTo(-1);
  expect(p.x).toBeLessThan(pose.position.x);
  view.update({ ...frame, replay: true });
  expect(mounted.visible).toBe(true);
  expect(reaper.visible).toBe(true);
  expect(missile.visible).toBe(false);
  view.update({ ...frame, payloadReleased: true });
  view.reset();
  expect(mounted.visible).toBe(true);
  expect(missile.visible).toBe(false);
  view.update({ ...frame, visible: false });
  expect(view.object.visible).toBe(false);
  view.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

it('reproduces the carrier departure when seeking back through release', async () => {
  const view = await createDroneFleet();
  const frame = { ...state, snapshot: { ...snapshot, ageS: 3 }, vehicle: 2 };
  view.update(frame);
  const carrier = view.object.getObjectByName('Reaper')!;
  const projectile = view.object.getObjectByName('Missile')!;
  const socket = carrier.getObjectByName('Mounted payload')!.getWorldPosition(new Vector3());
  expect(socket.x).toBeCloseTo(-2.23);
  expect(socket.y).toBeCloseTo(-0.54);
  expect(socket.z).toBeCloseTo(0);
  const release = { ...frame, payloadReleased: true };
  view.update({ ...release, payloadAgeS: 0 });
  expect(projectile.position.distanceTo(socket)).toBeLessThan(0.001);
  view.update({ ...release, payloadAgeS: 0.35 });
  expect(projectile.scale).toEqual(new Vector3(2, 2, 2));
  expect(carrier.visible).toBe(true);
  const midway = carrier.position.clone();
  expect(midway.y).toBeGreaterThan(1);
  view.update({ ...release, payloadAgeS: 1 });
  expect(carrier.visible).toBe(false);
  view.update({ ...release, payloadAgeS: 0.35, replay: true });
  expect(carrier.position).toEqual(midway);
  expect(projectile.scale).toEqual(new Vector3(2, 2, 2));
  expect(carrier.visible).toBe(true);
  view.update(frame);
  expect(carrier.position.length()).toBe(0);
  view.dispose();
});
