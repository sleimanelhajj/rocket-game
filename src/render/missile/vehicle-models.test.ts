import { Group, Mesh, BoxGeometry, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { Pose } from '@/core';
import { VEHICLE_MODELS } from '@/config/missile-visuals';
import { computeLauncherPlacement, findMissingNodes, socketPositionInModel } from './vehicle-placement';
import { createVehicleViews, loadVehicleModels, type VehicleModels } from './vehicle-models';

const SOCKET_RAIL = new Vector3(0, 3, 0.7165);
const SOCKET_EXHAUST = new Vector3(0, 0, -1.6);
const SOCKET_BOOSTER = new Vector3(0, 0, -2.3);

function tree(rootName: string, names: readonly string[], sockets: Record<string, Vector3>): Group {
  const root = new Group();
  root.name = rootName;
  for (const n of names) {
    const child = n in sockets ? new Object3D() : new Mesh(new BoxGeometry(0.1, 0.1, 0.1));
    child.name = n;
    const p = sockets[n];
    if (p) child.position.copy(p);
    root.add(child);
  }
  return root;
}

function fakeModels(): VehicleModels {
  const missile = tree('tomahawk', VEHICLE_MODELS.missile.requiredNodes, {
    socket_exhaust: SOCKET_EXHAUST,
    socket_booster: SOCKET_BOOSTER,
  });
  // the Blender export gives the socket its own rotation; only the position may be used
  missile.getObjectByName('socket_exhaust')?.rotation.set(-Math.PI / 2, 0, 0);
  const launcher = tree('launcher_01', VEHICLE_MODELS.launcher.requiredNodes, { socket_rail: SOCKET_RAIL });
  return { missile, launcher };
}

/** Same construction as the flight session: yaw (heading) then pitch up about local X. */
function launchPose(headingDeg: number, elevationDeg = 30, at = new Vector3(10, 8, -20)): Pose {
  const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (headingDeg * Math.PI) / 180);
  const pitch = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (-elevationDeg * Math.PI) / 180);
  return { position: at, orientation: yaw.multiply(pitch) };
}

function worldPos(o: Object3D): Vector3 {
  o.updateWorldMatrix(true, false);
  return o.getWorldPosition(new Vector3());
}

describe('findMissingNodes', () => {
  it('returns nothing when every required node exists', () => {
    expect(findMissingNodes(fakeModels().missile, VEHICLE_MODELS.missile.requiredNodes)).toEqual([]);
  });

  it('lists the required nodes that are missing', () => {
    const m = fakeModels().missile;
    m.remove(m.getObjectByName('socket_exhaust') as Object3D);
    expect(findMissingNodes(m, ['nose', 'socket_exhaust', 'nope'])).toEqual(['socket_exhaust', 'nope']);
  });
});

describe('socketPositionInModel', () => {
  it('returns the socket position relative to the model root, ignoring where the root is', () => {
    const m = fakeModels().missile;
    m.position.set(5, -2, 7);
    m.rotation.set(0.3, 1, 0);
    const p = socketPositionInModel(m, 'socket_exhaust');
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(-1.6);
  });

  it('handles sockets nested under transformed parts', () => {
    const m = fakeModels().missile;
    const holder = new Group();
    holder.position.set(0, 0, -1);
    const s = m.getObjectByName('socket_exhaust') as Object3D;
    s.position.set(0, 0, -0.6);
    holder.add(s);
    m.add(holder);
    expect(socketPositionInModel(m, 'socket_exhaust').z).toBeCloseTo(-1.6);
  });

  it('throws for an unknown socket', () => {
    expect(() => socketPositionInModel(fakeModels().missile, 'socket_nope')).toThrow(/socket_nope/);
  });
});

describe('computeLauncherPlacement', () => {
  it.each([0, 40, -125])('puts the rail socket exactly on the launch pose (heading %s°)', (headingDeg) => {
    const pose = launchPose(headingDeg);
    const { position, quaternion } = computeLauncherPlacement(SOCKET_RAIL, pose);
    const socketWorld = SOCKET_RAIL.clone().applyQuaternion(quaternion).add(position);
    expect(socketWorld.distanceTo(pose.position)).toBeCloseTo(0, 6);
  });

  it('keeps the launcher level and facing the launch heading', () => {
    const pose = launchPose(40);
    const { quaternion } = computeLauncherPlacement(SOCKET_RAIL, pose);
    const up = new Vector3(0, 1, 0).applyQuaternion(quaternion);
    expect(up.y).toBeCloseTo(1);
    const fwd = new Vector3(0, 0, 1).applyQuaternion(quaternion);
    expect(Math.atan2(fwd.x, fwd.z)).toBeCloseTo((40 * Math.PI) / 180);
  });

  it('puts the ground contact (origin) railHeight below the socket', () => {
    const pose = launchPose(0);
    expect(computeLauncherPlacement(SOCKET_RAIL, pose).position.y).toBeCloseTo(pose.position.y - SOCKET_RAIL.y);
  });
});

describe('createVehicleViews', () => {
  it('builds GLB views when models are given, without touching the templates', () => {
    const models = fakeModels();
    const views = createVehicleViews(models, launchPose(25), 5);
    expect(views.source).toBe('glb');
    expect(models.missile.parent).toBeNull();
    expect(models.launcher.parent).toBeNull();
    expect(views.missile.object.getObjectByName('nose')).toBeTruthy();
    views.missile.dispose();
    views.launcher.dispose();
  });

  it('aligns the launcher rail socket with the launch pose', () => {
    const pose = launchPose(25);
    const { launcher } = createVehicleViews(fakeModels(), pose, 5);
    const socket = launcher.object.getObjectByName('socket_rail') as Object3D;
    expect(worldPos(socket).distanceTo(pose.position)).toBeCloseTo(0, 5);
  });

  it('anchors the cruise flame at socket_exhaust, pointing back along -Z, longer with throttle', () => {
    const { missile } = createVehicleViews(fakeModels(), launchPose(0), 5);
    const snapshot = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };
    const plumeLen = (): number => (missile.object.getObjectByName('exhaust_plume') as Object3D).scale.z;
    const cruise = { propulsion: 'cruise' as const, boosterAttached: false };
    missile.update({ snapshot, throttle: 0.2, engineOn: true, visible: true, timeS: 0, ...cruise });
    const low = plumeLen();
    missile.update({ snapshot, throttle: 1, engineOn: true, visible: true, timeS: 0, ...cruise });
    const flame = missile.object.getObjectByName('exhaust_flame') as Object3D;
    expect(flame.visible).toBe(true);
    expect(flame.getObjectByProperty('isPointLight',true)).toBeUndefined();
    expect(worldPos(flame).distanceTo(SOCKET_EXHAUST)).toBeCloseTo(0, 5);
    expect(plumeLen()).toBeGreaterThan(low);
    const pos = new Vector3();
    const dir = new Vector3();
    missile.exhaust(pos, dir);
    expect(pos.distanceTo(SOCKET_EXHAUST)).toBeCloseTo(0, 5);
    expect(dir.z).toBeCloseTo(-1);
    missile.update({ snapshot, throttle: 0.5, engineOn: false, visible: true, timeS: 0, ...cruise });
    expect(flame.visible).toBe(false);
  });

  it('burns at the booster nozzle during boost, then hides the booster and drops a copy', () => {
    const { missile } = createVehicleViews(fakeModels(), launchPose(0), 5);
    const snapshot = { position: new Vector3(0, 100, 0), orientation: new Quaternion(), velocity: new Vector3(0, 0, 200) };
    const flame = missile.object.getObjectByName('exhaust_flame') as Object3D;
    const booster = missile.object.getObjectByName('booster') as Object3D;
    const base = { snapshot, throttle: 1, engineOn: true, visible: true };
    missile.update({ ...base, timeS: 0, propulsion: 'booster', boosterAttached: true });
    expect(flame.position.distanceTo(SOCKET_BOOSTER)).toBeCloseTo(0, 5);
    expect(booster.visible).toBe(true);
    const full = (missile.object.getObjectByName('exhaust_plume') as Object3D).scale.z;
    missile.update({ ...base, timeS: 0.1, propulsion: 'cruise', boosterAttached: false });
    expect(booster.visible).toBe(false);
    expect(flame.position.distanceTo(SOCKET_EXHAUST)).toBeCloseTo(0, 5);
    expect((missile.object.getObjectByName('exhaust_plume') as Object3D).scale.z).toBeLessThan(full * 0.5);
    expect(missile.debris.children).toHaveLength(1);
    missile.update({ ...base, timeS: 2, propulsion: 'cruise', boosterAttached: false });
    expect(missile.debris.children[0]!.position.y).toBeLessThan(100);
    missile.reset();
    expect(missile.debris.children).toHaveLength(0);
    expect(booster.visible).toBe(true);
  });

  it('allows repeated replay seeks through staging without spawning live debris', () => {
    const { missile } = createVehicleViews(fakeModels(), launchPose(0), 5);
    const snapshot = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };
    const base = { snapshot, throttle: 0, engineOn: false, visible: true, replay:true };
    for(const timeS of [0,4,0,4]) {
      missile.update({...base,timeS,boosterAttached:timeS===0});
      expect(missile.object.getObjectByName('booster')?.visible).toBe(timeS===0);
      expect(missile.debris.children).toHaveLength(0);
    }
    missile.dispose();
  });

  it('falls back to the placeholder views when no models are available', () => {
    const views = createVehicleViews(null, launchPose(0), 5);
    expect(views.source).toBe('placeholder');
    expect(views.missile.object.getObjectByName('exhaust_flame')).toBeTruthy();
  });
});

describe('loadVehicleModels', () => {
  it('resolves both model roots from the loader', async () => {
    const models = fakeModels();
    const load = (url: string) => Promise.resolve(url.includes('tomahawk') ? models.missile : models.launcher);
    const got = await loadVehicleModels(VEHICLE_MODELS, load);
    expect(got.missile).toBe(models.missile);
    expect(got.launcher).toBe(models.launcher);
  });

  it('rejects, naming the missing nodes, when a model is incomplete', async () => {
    const models = fakeModels();
    models.launcher.remove(models.launcher.getObjectByName('socket_rail') as Object3D);
    const load = (url: string) => Promise.resolve(url.includes('tomahawk') ? models.missile : models.launcher);
    await expect(loadVehicleModels(VEHICLE_MODELS, load)).rejects.toThrow(/socket_rail/);
  });

  it('rejects when the loader fails', async () => {
    await expect(loadVehicleModels(VEHICLE_MODELS, () => Promise.reject(new Error('404')))).rejects.toThrow('404');
  });
});
