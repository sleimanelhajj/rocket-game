import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { CAMERA_CONFIG } from '@/config/camera';
import { MAX_LEVEL } from '@/config/progression';
import { NEUTRAL_CONTROLS } from '@/core';
import { ArcRun } from '@/sim/arc-run';
import { ChaseCameraRig } from './chase-camera-rig';
import { DistanceCamera } from './distance-camera';
import { GAME_CONFIG } from '@/config/game';

it('updates the far clip and projection reversibly with the terrain view distance', () => {
  const rig = new ChaseCameraRig();
  rig.setViewDistance(3000);
  const near = rig.camera.projectionMatrix.clone();
  rig.setViewDistance(12000);
  expect(rig.camera.far).toBe(12000 * GAME_CONFIG.cameraFarMultiplier);
  expect(rig.camera.projectionMatrix.equals(near)).toBe(false);
  rig.setViewDistance(3000);
  expect(rig.camera.projectionMatrix.equals(near)).toBe(true);
});

const up = new Vector3(0, 1, 0);
const pad = {
  position: new Vector3(50, 0, 80),
  orientation: new Quaternion().setFromAxisAngle(up, 0.86),
};
const forward = new Vector3(0, 0, 1).applyQuaternion(pad.orientation);
const side = new Vector3().crossVectors(up, forward);
const origin = pad.position.clone().addScaledVector(up, 2);
const snapshot = (position: Vector3) => ({ position, orientation: pad.orientation, velocity: forward });

// Rotate a generic bounding box through the transition to exercise both long and short silhouettes.
const corners: Vector3[] = [];
for (const x of [-0.6, 0.6]) {
  for (const y of [-0.6, 0.6]) {
    for (const z of [-3.2, 3.2]) corners.push(new Vector3(x, y, z));
  }
}

describe('DistanceCamera', () => {
  it.each([390 / 844, 16 / 9])('follows the nose through A, D and release at aspect %f', (aspect) => {
    const camera = new PerspectiveCamera(60, aspect);
    const view = new DistanceCamera(camera, () => 0);
    const original = new ChaseCameraRig();
    const run = new ArcRun(
      { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 5000 },
      { x: 0, z: 0, heightM: 0 },
      { controls: MAX_LEVEL, fuel: 3, propulsion: 3, structure: 1, income: 0, radius: 0, warhead: 0 },
      0,
      { position: new Vector3(0, 5, 0), orientation: new Quaternion().setFromAxisAngle(up, Math.PI) },
    );
    const dt = 1 / 60;
    const start = { position: run.position.clone(), orientation: run.orientation.clone() };
    const previous = new Quaternion();
    let sweep = 0;
    for (let i = 0; i <= 240; i++) {
      const yaw = i < 120 ? 0 : i < 144 ? -1 : i < 174 ? 1 : 0;
      run.step({ ...NEUTRAL_CONTROLS, launch: i === 0, yaw }, dt);
      expect(run.phase).not.toBe('crashed');
      const frame = run.snapshot(1);
      view.update(start, frame, run.ageS, dt);
      if (i > 0) original.updateChase(frame, dt);
      if (i < 100) continue;
      expect(camera.position).toEqual(original.camera.position);
      expect(camera.quaternion.toArray()).toEqual(original.camera.quaternion.toArray());
      if (i >= 120) sweep += previous.angleTo(camera.quaternion);
      previous.copy(camera.quaternion);
      camera.updateMatrixWorld();
      const center = frame.position.clone().project(camera);
      expect(Math.abs(center.x)).toBeLessThan(0.1);
      if (i === 142 || i === 172) {
        const nose = new Vector3(0, 0, 3)
          .applyQuaternion(frame.orientation)
          .add(frame.position)
          .project(camera);
        expect((nose.x - center.x) * yaw).toBeGreaterThan(0);
      }
    }
    expect(sweep).toBeGreaterThan(0.15);
    expect(sweep).toBeLessThan(0.95);
  });

  it('advances the transition on each visible frame at 165 Hz', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const run = new ArcRun(
      { groundHeightAt: () => 0, seaLevel: -1, halfExtent: 5000 },
      { x: pad.position.x, z: pad.position.z, heightM: 0 },
      { controls: MAX_LEVEL, fuel: 0, propulsion: 0, structure: 0, income: 0, radius: 0, warhead: 0 },
      0,
      { position: origin, orientation: pad.orientation },
    );
    run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
    for (let i = 0; i < 120; i++) {
      const ticks = (i * 60) / 165;
      while (run.phase !== 'crashed' && run.ageS * 60 < Math.floor(ticks) + 0.5)
        run.step(NEUTRAL_CONTROLS, 1 / 60);
      expect(run.phase).not.toBe('crashed');
      const frame = run.snapshot(ticks % 1);
      const before = camera.quaternion.clone();
      view.update(pad, frame, frame.ageS, 1 / 165);
      if (i >= 102) {
        const change = before.angleTo(camera.quaternion);
        expect(change).toBeGreaterThan(0.001);
        expect(change).toBeLessThan(0.005);
      }
    }
  });

  it.each([
    [320, 568, 30],
    [390, 844, 60],
    [568, 320, 60],
    [1920, 1080, 30],
  ])('keeps a turning, steeply rising subject in frame at %i × %i and %i Hz', (w, h, hz) => {
    const camera = new PerspectiveCamera(60, w / h, 0.5, 20000);
    const view = new DistanceCamera(camera, () => 0);
    const position = origin.clone();
    const rotation = new Quaternion();
    const point = new Vector3();
    const velocity = new Vector3();
    const modelForward = new Vector3(0, 0, 1);
    for (let frame = 0; frame <= hz * 3; frame++) {
      const t = frame / hz;
      velocity
        .copy(up)
        .multiplyScalar(25)
        .addScaledVector(forward, 2 + t * 18)
        .addScaledVector(side, t * t);
      if (frame > 0) position.addScaledVector(velocity, 1 / hz);
      rotation.setFromUnitVectors(modelForward, point.copy(velocity).normalize());
      view.update(pad, { position, orientation: rotation, velocity }, t, 1 / hz);
      camera.updateMatrixWorld();

      const center = point.copy(position).project(camera);
      if (frame === 0) {
        expect(center.x).toBeCloseTo(0);
        expect(center.y).toBeCloseTo(0.28);
      }
      for (const corner of corners) {
        point.copy(corner).applyQuaternion(rotation).add(position).project(camera);
        expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(0.85);
        expect(Math.abs(point.z)).toBeLessThan(1);
        if (frame === 0) expect(point.y).toBeGreaterThan(-0.1);
      }
    }
  });

  it('looks forward over the back with a slight side offset and eases directly behind', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    view.update(pad, snapshot(origin), 0, 1 / 60);
    const heading = camera.getWorldDirection(new Vector3()).setY(0).normalize();
    expect(heading.dot(forward)).toBeGreaterThan(0.95);
    const eye = camera.position.clone().sub(origin);
    expect(eye.dot(forward)).toBeCloseTo(-19);
    expect(eye.dot(side)).toBeCloseTo(5);
    expect(eye.y).toBeCloseTo(3.5);
    expect(camera.fov).toBe(50);
    let lateral = eye.dot(side);
    for (let frame = 1; frame <= 90; frame++) {
      const t = frame / 60;
      const p = origin.clone().addScaledVector(forward, t);
      const previous = camera.position.clone();
      const rotation = camera.quaternion.clone();
      const fov = camera.fov;
      view.update(pad, snapshot(p), t, 1 / 60);
      const offset = eye.copy(camera.position).sub(p);
      expect(offset.dot(side)).toBeLessThanOrEqual(lateral + 1e-8);
      expect(offset.dot(forward)).toBeLessThan(-13);
      expect(camera.position.distanceTo(previous)).toBeLessThan(0.3);
      expect(camera.quaternion.angleTo(rotation)).toBeLessThan(0.04);
      expect(Math.abs(camera.fov - fov)).toBeLessThan(0.3);
      lateral = offset.dot(side);
    }
    expect(lateral).toBeCloseTo(0);
  });

  it('holds a paused transition and restores the exact pad composition on retry', () => {
    const camera = new PerspectiveCamera(60, 390 / 844);
    const view = new DistanceCamera(camera, () => 0);
    const pose = () => [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov];
    view.update(pad, snapshot(origin), 0, 1 / 60);
    const start = pose();
    const frame = snapshot(origin.clone().addScaledVector(forward, 10));
    view.update(pad, frame, 0.55, 1 / 60);
    const paused = pose();
    view.update(pad, frame, 0.55, 0);
    expect(pose()).toEqual(paused);
    view.update(pad, frame, 2, 1 / 60);
    view.update(pad, snapshot(origin), 0, 1 / 60);
    expect(pose()).toEqual(start);
  });

  it('aims after clearing terrain, even with a vertical pad axis', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 20);
    const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    view.update({ ...pad, orientation }, snapshot(origin), 0, 1 / 60);
    camera.updateMatrixWorld();
    expect(camera.position.y).toBeCloseTo(20 + CAMERA_CONFIG.groundClearanceM);
    const center = origin.clone().project(camera);
    expect(center.x).toBeCloseTo(0);
    expect(center.y).toBeCloseTo(0.28);
  });

  it('gives a short starter run at least one second of full chase', () => {
    const camera = new PerspectiveCamera(60, 16 / 9);
    const view = new DistanceCamera(camera, () => 0);
    view.update(pad, snapshot(origin), 0, 1 / 60);
    const eye = new Vector3();
    let chaseFrames = 0;
    for (let frame = 1; frame < 150; frame++) {
      const position = origin.clone().addScaledVector(forward, frame / 2);
      view.update(pad, snapshot(position), frame / 60, 1 / 60);
      const lateral = eye.copy(camera.position).sub(position).dot(side);
      if (Math.abs(lateral) < 1e-8 && camera.fov === CAMERA_CONFIG.chase.baseFovDeg) chaseFrames++;
    }
    expect(chaseFrames).toBeGreaterThanOrEqual(60);
  });

  it('matches Play at ordinary speeds including smoothing, FOV and pause behavior', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const original = new ChaseCameraRig();
    for (const t of [0, 0.65, 0.8, 1, 1.2, 1.3, 1.35, 2.4, 3, 5]) {
      const p = origin.clone().addScaledVector(forward, t * 70);
      const frame = { ...snapshot(p), velocity: forward.clone().multiplyScalar(Math.min(t * 50, 75)) };
      view.update(pad, frame, t, 1 / 60);
      if (t > 0) original.updateChase(frame, 1 / 60);
      if (t < 1.35) continue;
      view.update(pad, frame, t, 0);
      expect(camera.position).toEqual(original.camera.position);
      expect(camera.quaternion.toArray()).toEqual(original.camera.quaternion.toArray());
      expect(camera.fov).toEqual(original.camera.fov);
    }
    view.update(pad, snapshot(origin), 0, 1 / 60);
    view.update(pad, snapshot(origin), 3, 1 / 60);
    original.reset();
    original.updateChase(snapshot(origin), 1 / 60);
    expect(camera.position).toEqual(original.camera.position);
  });

  it('eases back along the viewing axis and reverses without drift, preserving the original FOV', () => {
    const camera = new PerspectiveCamera();
    const motion = { matches: false };
    const view = new DistanceCamera(camera, () => 0, motion);
    const reference = new ChaseCameraRig();
    const frame = { ...snapshot(origin), velocity: forward.clone() };
    for (const [speed, offset] of [
      [200, 0],
      [610, 0.7],
      [1020, 1.4],
      [1020, 1.4],
      [610, 0.7],
      [200, 0],
    ] as const) {
      frame.velocity.copy(forward).multiplyScalar(speed);
      view.update(pad, frame, 5, 1 / 60);
      reference.updateChase(frame, 1 / 60);
      const delta = camera.position.clone().sub(reference.camera.position);
      const expected = reference.camera.getWorldDirection(new Vector3()).multiplyScalar(-offset);
      expect(delta.distanceTo(expected)).toBeLessThan(1e-7);
      expect(camera.quaternion.toArray()).toEqual(reference.camera.quaternion.toArray());
      expect(camera.fov).toEqual(reference.camera.fov);
      const paused = camera.position.clone();
      frame.velocity.copy(forward).multiplyScalar(speed + 2);
      view.update(pad, frame, 5, 0);
      expect(camera.position).toEqual(paused);
    }
    motion.matches = true;
    frame.velocity.copy(forward).multiplyScalar(1020);
    view.update(pad, frame, 5, 1 / 60);
    reference.updateChase(frame, 1 / 60);
    expect(camera.position).toEqual(reference.camera.position);
  });

  it('checks ground clearance at the pulled-back eye', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, (_x, z) => (z < -15 ? 10 : 0));
    const frame = {
      position: new Vector3(0, 2, 0),
      orientation: new Quaternion(),
      velocity: new Vector3(0, 0, 1020),
    };
    view.update(pad, frame, 3, 1 / 60);
    expect(camera.position.z).toBeLessThan(-15);
    expect(camera.position.y).toBeCloseTo(10 + CAMERA_CONFIG.groundClearanceM);
  });

  it.each([30, 60])('keeps high-speed turns framed through 1,020 m/s at %i Hz', (hz) => {
    const camera = new PerspectiveCamera(60, 390 / 844);
    const view = new DistanceCamera(camera, () => 0);
    const frame = { position: origin.clone(), orientation: pad.orientation.clone(), velocity: new Vector3() };
    const reference = new ChaseCameraRig();
    for (let i = 0; i < 3 * hz; i++) {
      const t = i / hz;
      const speed = Math.min(1020, 200 + 600 * t);
      const angle = 0.15 * Math.sin(3 * t);
      frame.velocity.copy(forward).applyAxisAngle(up, angle).multiplyScalar(speed);
      frame.orientation.setFromAxisAngle(up, angle).multiply(pad.orientation);
      frame.position.addScaledVector(frame.velocity, 1 / hz);
      view.update(pad, frame, 2 + t, 1 / hz);
      // A stationary reference retains the same direction smoothing without translation.
      reference.updateChase({ ...frame, position: origin }, 1 / hz);
      const local = camera.position.clone().sub(frame.position);
      const referenceEye = reference.camera.position.clone().sub(origin);
      const tSpeed = (speed - 200) / 820;
      const pullback = 1.4 * tSpeed * tSpeed * (3 - 2 * tSpeed);
      referenceEye.addScaledVector(reference.camera.getWorldDirection(new Vector3()), -pullback);
      expect(local.distanceTo(referenceEye)).toBeLessThan(1e-7);
      expect(camera.quaternion.angleTo(reference.camera.quaternion)).toBeLessThan(1e-6);
      expect(camera.fov).toBeCloseTo(reference.camera.fov);
      camera.updateMatrixWorld();
      const projected = frame.position.clone().project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(0.1);
      expect(Math.abs(projected.y)).toBeLessThan(0.4);
    }
    const eye = camera.position.clone();
    view.update(pad, frame, 5, 0);
    expect(camera.position).toEqual(eye);
    const travel = frame.velocity.clone().multiplyScalar(1 / hz);
    const final = frame.position.clone().add(travel);
    for (let i = 0; i < 3; i++) {
      view.impact(final);
      expect(camera.position.distanceTo(eye.clone().add(travel))).toBeLessThan(1e-7);
      camera.updateMatrixWorld();
      const center = final.clone().project(camera);
      expect(center.x).toBeCloseTo(0);
      expect(center.y).toBeCloseTo(0);
    }
    view.update(pad, snapshot(origin), 0, 1 / hz);
    const reset = camera.position.clone();
    view.impact(origin);
    expect(camera.position).toEqual(reset);
  });

  it('carries half the displacement at the midpoint and clears terrain on impact', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const frame = { ...snapshot(origin.clone()), velocity: forward.clone().multiplyScalar(137.5) };
    view.update(pad, frame, 2, 1 / 60);
    const eye = camera.position.clone();
    frame.position.addScaledVector(forward, 2);
    view.update(pad, frame, 2 + 1 / 60, 1 / 60);
    const remaining = Math.exp(-CAMERA_CONFIG.smoothing.positionRatePerS / 60);
    expect(camera.position.clone().sub(eye).dot(forward)).toBeCloseTo(2 - remaining);
    const before = camera.position.clone();
    view.impact(frame.position.clone().addScaledVector(forward, 4).setY(-20));
    expect(camera.position.clone().sub(before).dot(forward)).toBeCloseTo(2);
    expect(camera.position.y).toBeCloseTo(CAMERA_CONFIG.groundClearanceM);
  });

  it.each([-1, 1])('keeps the screen upright through repeated vertical crossings (sign %i)', (sign) => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const original = new ChaseCameraRig();
    const position = new Vector3(0, 100, 0);
    const velocity = new Vector3();
    const frame = { ...snapshot(position), velocity };
    const direction = new Vector3();
    const reference = new Vector3();
    for (let i = 0; i < 180; i++) {
      const previous = camera.quaternion.clone();
      const nearVertical = i >= 10 && i < 135;
      velocity.set(0, sign * 40, nearVertical ? 0.4 * Math.cos(i / 5) : 8);
      original.updateChase(frame, 1 / 60);
      view.update(pad, frame, 3 + i / 60, 1 / 60);
      expect(camera.position).toEqual(original.camera.position);
      expect(camera.fov).toBe(original.camera.fov);
      camera.getWorldDirection(direction);
      original.camera.getWorldDirection(reference);
      expect(direction.distanceTo(reference)).toBeLessThan(1e-8);
      if (i > 0) expect(previous.angleTo(camera.quaternion)).toBeLessThan(0.1);
      if (i === 0 || i === 179)
        expect(camera.quaternion.toArray()).toEqual(original.camera.quaternion.toArray());
      if (i === 85) {
        const paused = camera.quaternion.clone();
        view.update(pad, frame, 3 + i / 60, 0);
        expect(paused.angleTo(camera.quaternion)).toBeLessThan(1e-6);
      }
    }
  });

  it('keeps easing in one direction when leaving vertical with small sideways jitter', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const frame = snapshot(new Vector3(0, 100, 0));
    for (let i = 0; i < 190; i++) {
      const previous = camera.quaternion.clone();
      const velocity = new Vector3(i > 100 ? Math.cos(i * 2) * 1e-5 : 0, -40, 8 - i * 0.085);
      view.update(pad, { ...frame, velocity }, 4 + i / 60, 1 / 60);
      if (i > 0) expect(previous.angleTo(camera.quaternion)).toBeLessThan(0.25);
    }
  });

  it('preserves the screen orientation when the final point is across vertical', () => {
    const camera = new PerspectiveCamera();
    const view = new DistanceCamera(camera, () => 0);
    const position = new Vector3(0, 100, 0);
    view.update(pad, { ...snapshot(position), velocity: new Vector3(0, -40, 0.1) }, 5, 1 / 60);
    const previous = camera.quaternion.clone();
    const finalPoint = camera.position.clone().add(new Vector3(0, -20, -0.01));
    for (let i = 0; i < 3; i++) {
      view.impact(finalPoint);
      expect(previous.angleTo(camera.quaternion)).toBeLessThan(0.01);
      camera.updateMatrixWorld();
      const point = finalPoint.clone().project(camera);
      expect(point.x).toBeCloseTo(0);
      expect(point.y).toBeCloseTo(0);
    }
  });

  it.each([0.35, 1, 4])('holds the final viewpoint and centres impact at %fs', (age) => {
    const camera = new PerspectiveCamera(60, 390 / 844);
    const view = new DistanceCamera(camera, () => 0);
    view.update(pad, snapshot(origin), age, 1 / 60);
    const eye = camera.position.clone();
    const fov = camera.fov;
    const finalPoint = origin.clone().addScaledVector(side, 4).setY(0);
    for (let frame = 0; frame < 2; frame++) {
      view.impact(finalPoint);
      camera.updateMatrixWorld();
      expect(camera.position).toEqual(eye);
      expect(camera.fov).toBe(fov);
      const projected = finalPoint.clone().project(camera);
      expect(projected.x).toBeCloseTo(0);
      expect(projected.y).toBeCloseTo(0);
      expect(Math.abs(projected.z)).toBeLessThan(1);
    }
  });
});
it('keeps a heavy hull in frame at the pad and in profile', async () => {
  const { flightView } = await import('./flight-views');
  const camera = new PerspectiveCamera(55, 16 / 9);
  const pose = { position: new Vector3(0, 12, 0), orientation: new Quaternion(), velocity: new Vector3() };
  flightView(camera, pose, 'profile', 2, () => 0, 35.3);
  camera.updateMatrixWorld();
  for (const z of [-17.65, 17.65]) {
    const p = new Vector3(0, 12, z).project(camera);
    expect(Math.abs(p.x)).toBeLessThan(0.9);
  }
});

it('cuts to the pad on breach even when the flight is kilometres away', () => {
  const camera = new PerspectiveCamera();
  camera.position.set(150, 5000, -58000);
  const pad = new Vector3(10, 32, 42);
  new DistanceCamera(camera, () => 28).platformImpact(pad);
  expect(camera.position.toArray()).toEqual([10, 40, 64]);
  expect(camera.getWorldDirection(new Vector3()).dot(pad.sub(camera.position).normalize())).toBeCloseTo(1);
});
