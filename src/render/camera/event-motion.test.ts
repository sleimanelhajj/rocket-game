import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { eventMotion } from './event-motion';

it('limits the kick by distance and restores the authoritative view exactly', () => {
  const camera = new PerspectiveCamera();
  const base = camera.quaternion.clone();
  const cue = eventMotion(camera);
  function sample(distance: number) {
    cue.start('impact', new Vector3(0, 0, -distance));
    cue.apply(0.05, false);
    const angle = base.angleTo(camera.quaternion);
    cue.restore();
    expect(camera.quaternion.equals(base)).toBe(true);
    return angle;
  }
  const close = sample(2);
  expect(close).toBeGreaterThan(0);
  expect(close).toBeLessThan(0.0105);
  expect(sample(100)).toBeLessThan(close / 3);
  cue.apply(0.5, false);
  expect(camera.quaternion.equals(base)).toBe(true);
  cue.start('launch', new Vector3());
  cue.apply(0.04, true);
  expect(camera.quaternion.equals(base)).toBe(true);
  cue.reset();
  cue.apply(0.02, false);
  expect(camera.quaternion.equals(base)).toBe(true);
});

it('increases kick for each upgrade even as the camera pulls back, and stops cleanly', () => {
  const camera = new PerspectiveCamera();
  const original = camera.quaternion.clone();
  const cue = eventMotion(camera);
  function sample(warhead: number, radius: number, distance: number) {
    cue.start('impact', new Vector3(0, 0, -distance), { warhead, radius });
    cue.apply(0.04, false);
    const angle = original.angleTo(camera.quaternion);
    cue.restore();
    expect(camera.quaternion.equals(original)).toBe(true);
    return angle;
  }
  const base = sample(0, 0, 18);
  expect(sample(20, 0, 75)).toBeGreaterThan(base);
  expect(sample(0, 20, 120)).toBeGreaterThan(base);
  const max = sample(40, 40, 750);
  expect(max).toBeGreaterThan(0.009);
  expect(max).toBeLessThan(0.05);
  cue.apply(2, false);
  expect(camera.quaternion.equals(original)).toBe(true);
  cue.start('impact', new Vector3(), { warhead: 40, radius: 40 });
  cue.apply(0.02, true);
  expect(camera.quaternion.equals(original)).toBe(true);
});
