import { Mesh, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import { createSpeedEffects } from './speed-effects';

function setup() {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.rotation.set(0.1, 0.3, 0.2);
  const rotation = camera.quaternion.clone();
  const motion = { matches: false };
  const pose = { position: new Vector3(7, 22, 31), orientation: new Quaternion() };
  const fx = createSpeedEffects(scene, camera, motion);
  function mesh(name: string) {
    const found = scene.getObjectByName(name);
    if (!(found instanceof Mesh)) throw Error(name);
    return found;
  }
  return {
    scene,
    camera,
    rotation,
    pose,
    fx,
    motion,
    veil: mesh('speed-veil'),
    ripple: mesh('speed-ripple'),
  };
}

describe('Distance Run speed cues', () => {
  it('reuses single-pass translucent bands with soft edges and no depth writes', () => {
    const { fx, pose, veil, ripple } = setup();
    const shapes = [veil.geometry, ripple.geometry];
    fx.update(pose, 340, 0.02);
    for (const band of [veil, ripple]) {
      expect(band.material).toMatchObject({
        vertexColors: true,
        forceSinglePass: true,
        transparent: true,
        depthWrite: false,
        depthTest: true,
      });
      const color = band.geometry.getAttribute('color');
      expect(color.itemSize).toBe(4);
      expect(color.getW(0)).toBe(0);
      expect(color.getW(color.count - 1)).toBe(0);
      expect(color.getW(Math.floor(color.count / 2))).toBeGreaterThan(0);
    }
    fx.reset();
    fx.update(pose, 341, 0.1);
    expect(veil.geometry).toBe(shapes[0]);
    expect(ripple.geometry).toBe(shapes[1]);
    fx.dispose();
  });

  it('reserves the kick for the crossing and restores exact camera orientation', () => {
    const { fx, pose, camera, rotation, veil, ripple } = setup();
    fx.update(pose, 290, 0.01);
    expect(veil.visible || ripple.visible).toBe(false);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 320, 0.01);
    expect(veil.visible).toBe(true);
    expect(veil.getWorldPosition(new Vector3())).toEqual(pose.position);
    const rising = veil.material.opacity;
    expect(rising).toBeGreaterThan(0);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.restoreCamera();
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 340, 0.01);
    expect(veil.material.opacity).toBeGreaterThan(rising);
    expect(camera.quaternion.angleTo(rotation)).toBeGreaterThan(0.006);
    expect(camera.quaternion.angleTo(rotation)).toBeLessThan(0.011);
    fx.restoreCamera();
    fx.update(pose, 1020, 1);
    expect(veil.visible).toBe(true);
    expect(veil.material.opacity).toBeGreaterThan(0);
    expect(veil.material.opacity).toBeLessThan(0.13);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.restoreCamera();
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.dispose();
  });

  it('lets the approach fade even if the player holds speed just below the crossing', () => {
    const { fx, pose, camera, rotation, veil, ripple } = setup();
    fx.update(pose, 339, 0.01);
    const peak = veil.material.opacity;
    fx.update(pose, 339, 3.5);
    expect(veil.material.opacity).toBeCloseTo(peak / 2);
    fx.update(pose, 339, 1.1);
    expect(veil.visible).toBe(false);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 341, 0.03);
    expect(veil.visible).toBe(false);
    expect(ripple.visible).toBe(true);
    expect(camera.quaternion.angleTo(rotation)).toBeGreaterThan(0.006);
    fx.dispose();
  });

  it('attenuates the one-time kick at a distance and stops by 0.32 seconds', () => {
    const { fx, pose, camera, rotation } = setup();
    for (const distance of [20, 80, 120]) {
      fx.reset();
      camera.position.copy(pose.position);
      camera.position.z += distance;
      fx.update(pose, 340, 0.01);
      expect(camera.quaternion.angleTo(rotation)).toBeCloseTo(
        distance === 20 ? 0.008 : distance === 80 ? 0.004 : 0,
        5,
      );
      fx.update(pose, 340, 0.33);
      expect(camera.quaternion.equals(rotation)).toBe(true);
    }
    fx.dispose();
  });

  it.each([340, 1020])('settles the camera completely at %i m/s after fading once', (speed) => {
    const { fx, pose, camera, rotation, veil, ripple, motion } = setup();
    fx.update(pose, speed, 0.01);
    fx.update(pose, speed, 0.45);
    expect(veil.material.opacity).toBeCloseTo(0.13);
    fx.update(pose, speed, 1.36);
    expect(veil.visible || ripple.visible).toBe(false);
    expect(veil.parent?.visible).toBe(false);
    for (let i = 0; i < 120; i++) {
      fx.update(pose, speed, 1 / 60);
      expect(camera.quaternion.equals(rotation)).toBe(true);
      fx.restoreCamera();
      expect(camera.quaternion.equals(rotation)).toBe(true);
    }
    fx.update(pose, speed, 0);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 300, 0.03);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 350, 0.02);
    expect(veil.visible || ripple.visible).toBe(false);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    motion.matches = true;
    fx.update(pose, speed, 0.02);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    motion.matches = false;
    fx.update(pose, speed, 0.02, true);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.reset();
    fx.update(pose, 340, 0.01);
    expect(veil.visible && ripple.visible).toBe(true);
    expect(camera.quaternion.angleTo(rotation)).toBeGreaterThan(0.006);
    fx.dispose();
  });

  it('expands and fades once per run even when speed crosses repeatedly', () => {
    const { fx, pose, ripple } = setup();
    fx.update(pose, 339, 0.1);
    expect(ripple.visible).toBe(false);
    fx.update(pose, 341, 0.1);
    expect(ripple.visible).toBe(true);
    const start = ripple.scale.x;
    const alpha = ripple.material.opacity;
    fx.update(pose, 400, 0.25);
    expect(ripple.scale.x).toBeGreaterThan(start);
    expect(ripple.material.opacity).toBeLessThan(alpha);
    const paused = ripple.scale.x;
    fx.update(pose, 400, 0);
    expect(ripple.scale.x).toBe(paused);
    fx.update(pose, 290, 0.41);
    expect(ripple.visible).toBe(false);
    fx.update(pose, 350, 0.1);
    expect(ripple.visible).toBe(false);
    fx.reset();
    fx.update(pose, 350, 0.1);
    expect(ripple.visible).toBe(true);
    fx.dispose();
  });

  it('shows the crossing even if the first frame above the threshold is fatal', () => {
    const { fx, pose, ripple, veil, camera, rotation } = setup();
    fx.update(pose, 341, 0, true);
    expect(ripple.visible).toBe(true);
    expect(veil.visible).toBe(false);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.update(pose, 341, 0.02, true);
    expect(camera.quaternion.angleTo(rotation)).toBeGreaterThan(0.002);
    fx.update(pose, 341, 0.64, true);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    expect(ripple.visible).toBe(false);
    fx.dispose();
  });

  it('uses the simulation crossing flag if a full crossing happens between frames', () => {
    const { fx, pose, ripple } = setup();
    fx.update(pose, 340, 0.02, false, false);
    expect(ripple.visible).toBe(false);
    fx.update(pose, 339, 0.02, false, true);
    expect(ripple.visible).toBe(true);
    fx.update(pose, 338, 0.7, false, true);
    expect(ripple.visible).toBe(false);
    fx.dispose();
  });

  it('respects a live change in reduced motion, retaining a static fading cue', () => {
    const { motion, fx, pose, camera, rotation, ripple, veil } = setup();
    fx.update(pose, 330, 0.01);
    fx.restoreCamera();
    motion.matches = true;
    fx.update(pose, 340, 0.01);
    const alpha = ripple.material.opacity;
    const width = veil.scale.x;
    fx.update(pose, 340, 0.2);
    expect(veil.scale.x).toBe(width);
    expect(ripple.scale.x).toBe(3);
    expect(ripple.material.opacity).toBeLessThan(alpha);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.dispose();
  });

  it('hides both effects outside Distance Run and detaches the group on cleanup', () => {
    const { fx, scene, pose, veil, ripple, camera, rotation } = setup();
    fx.update(pose, 340, 0.02);
    fx.update(undefined, 340, 0.02);
    expect(veil.visible || ripple.visible).toBe(false);
    expect(camera.quaternion.equals(rotation)).toBe(true);
    fx.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

it('streams peripheral air trails above Mach one and stops at impact, pause or reduced motion', () => {
  const { fx, scene, pose, motion } = setup();
  fx.update(pose, 340, 0.01);
  const wake = scene.getObjectByName('supersonic-streaks') as Mesh;
  expect(wake?.visible).toBe(false);
  fx.update(pose, 500, 3);
  expect(wake.visible).toBe(true);
  const pos = wake.geometry.getAttribute('position');
  const start = Array.from(pos.array);
  fx.update(pose, 500, 0);
  expect(Array.from(pos.array)).toEqual(start);
  fx.update(pose, 1020, 0.03);
  expect(Array.from(pos.array)).not.toEqual(start);
  motion.matches = true;
  fx.update(pose, 1020, 0.03);
  expect(wake.visible).toBe(false);
  motion.matches = false;
  fx.update(pose, 1020, 0.03, true);
  expect(wake.visible).toBe(false);
  fx.dispose();
  expect(scene.children).toHaveLength(0);
});
