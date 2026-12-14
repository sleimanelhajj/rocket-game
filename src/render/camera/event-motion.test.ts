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
