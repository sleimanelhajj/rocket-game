import { expect, it } from 'vitest';
import { DRONES } from './career';
import { DRONE_AIRFRAMES, droneAirframe } from './drone-airframes';

it('matches shop order and provides a starter fallback', () => {
  expect(DRONE_AIRFRAMES.map((a) => a.name)).toEqual(DRONES.map((d) => d.name));
  DRONES.forEach((_, index) => expect(droneAirframe(index)).toBe(DRONE_AIRFRAMES[index]));
  for (const index of [-1, 1.5, DRONES.length, NaN]) expect(droneAirframe(index)).toBe(DRONE_AIRFRAMES[0]);
});

it('includes the FPV rotor discs and uses metre dimensions for the fixed wings', () => {
  const quad = droneAirframe(0);
  expect(quad.span).toBeCloseTo(0.2861, 4);
  expect(quad.length).toBe(quad.span);
  expect(DRONE_AIRFRAMES.slice(1).map((a) => [a.length, a.span])).toEqual([
    [3.5, 2.5],
    [11, 20.1],
    [14.5, 10],
    [11.63, 18.93],
    [14, 20],
  ]);
});

it('reserves wheel travel for runway aircraft and vertical rise for the quad', () => {
  expect(DRONE_AIRFRAMES.map((a) => [a.departure, a.groundHeight, a.rollSeconds, a.rotationSeconds])).toEqual(
    [
      ['pad', 0.055, 0.42, 0.45],
      ['rail', 0.28, 0, 0],
      ['runway', 2.1, 1.8, 0.75],
      ['runway', 1.85, 1.35, 0.65],
      ['runway', 2, 1.55, 0.72],
      ['runway', 2.3, 1.7, 0.8],
    ],
  );
});

it('keeps all aircraft slower than rockets with distinct handling and extra late-game endurance', () => {
  expect(DRONE_AIRFRAMES.every((a) => a.speedScale > 0 && a.speedScale < 1 && a.handling > 0)).toBe(true);
  expect(new Set(DRONE_AIRFRAMES.map((a) => a.handling)).size).toBe(DRONES.length);
  expect(DRONE_AIRFRAMES.map((a) => a.endurance)).toEqual([1, 1, 1, 1.4, 2, 2]);
});
