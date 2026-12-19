import { Vector3 } from 'three';
import { approachCue } from './approach-cue';

function descent(altitudeM: number, drop: number, surface = 50) {
  return {
    phase: 'cruise' as const,
    position: new Vector3(0, surface + altitudeM, 0),
    velocity: new Vector3(0, -drop, 22),
    altitudeM,
    interceptProgress: 0,
  };
}

it('swells during a short descent, fades on a pull-up and stops on contact', () => {
  const values = [60, 11, 5, 1].map((h) => approachCue(descent(h, 10), 0));
  expect(values[0]).toBe(0);
  expect(values[1]).toBeGreaterThan(0);
  expect(values[2]).toBeGreaterThan(values[1]!);
  expect(values[3]).toBeGreaterThan(0.85);
  expect(approachCue(descent(3, -18), 0)).toBe(0);
  expect(approachCue({ ...descent(0, 24), phase: 'crashed' }, 0)).toBe(0);
});

it('warns on fast descents even with no fuel and stays quiet on level passes, water and shield endings', () => {
  expect(approachCue({ ...descent(280, 540), phase: 'coast' }, 0)).toBeGreaterThan(0.5);
  expect(approachCue(descent(10, 0), 0)).toBe(0);
  expect(approachCue(descent(10, 28, 2), 2)).toBe(0);
  expect(approachCue({ ...descent(4, 28), phase: 'prelaunch' }, 0)).toBe(0);
  expect(approachCue({ ...descent(3, 27), interceptProgress: 0.4 }, 0)).toBe(0);
});
