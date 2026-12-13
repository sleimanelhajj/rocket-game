import { AdaptiveResolution } from './adaptive-resolution';

function frames(controller: AdaptiveResolution, count: number, dt = 1 / 30) {
  let scale = 1;
  for (let i = 0; i < count; i++) scale = controller.update(dt, true);
  return scale;
}

it('requires sustained misses, ignores a single hitch and resets evidence across gaps', () => {
  const controller = new AdaptiveResolution();
  for (let i = 0; i < 10; i++) {
    expect(controller.update(0.08, true)).toBe(1);
    expect(frames(controller, 30, 1 / 60)).toBe(1);
  }
  expect(frames(controller, 20)).toBe(1);
  expect(controller.update(0.25, true)).toBe(1);
  expect(frames(controller, 20)).toBe(1);
  expect(frames(controller, 14)).toBe(0.9);
});

it('bounds the reduction and recovers only with sustained smooth frames', () => {
  const controller = new AdaptiveResolution();
  expect(frames(controller, 300)).toBe(0.7);
  expect(frames(controller, 120, 1 / 60)).toBe(0.7);
  expect(frames(controller, 135, 1 / 60)).toBe(0.8);
  expect(frames(controller, 900, 1 / 60)).toBe(1);
});

it('restores full resolution and drops pressure when paused, disabled or resized', () => {
  const controller = new AdaptiveResolution();
  expect(frames(controller, 35)).toBe(0.9);
  expect(controller.update(1 / 30, false)).toBe(1);
  expect(frames(controller, 20)).toBe(1);
  expect(frames(controller, 25)).toBe(0.9);
  controller.reset();
  expect(frames(controller, 20)).toBe(1);
});
