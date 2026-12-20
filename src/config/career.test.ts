import { expect, it } from 'vitest';
import {
  DEFAULT_CAREER,
  DRONES,
  TRACKS,
  VEHICLES,
  canBuyVehicle,
  nextCost,
  nextVehicle,
  trackCap,
  vehiclesFor,
} from './career';
import { canEquip } from './finale';
import { targetUnlocked } from './target-course';

it('keeps legacy careers on the original fleet and splits only the last band for drones', () => {
  expect(vehiclesFor(DEFAULT_CAREER)).toBe(VEHICLES);
  expect(vehiclesFor({ drone: false })).toBe(VEHICLES);
  expect(vehiclesFor({ drone: true })).toBe(DRONES);
  expect(DRONES.map((d) => d.name)).toEqual([
    'FPV quad',
    'Shahed-136',
    'MQ-9 Reaper',
    'Kızılelma',
    'X-47B',
    'S-70 Okhotnik',
  ]);
  DRONES.forEach((d, i) => {
    const original = VEHICLES[Math.min(i, 4)]!;
    expect(d.price).toBe(i < 4 ? original.price : original.price / 2);
    expect(d.structure).toBe(original.structure);
    expect(d.cap).toBe(i === 4 ? 36 : original.cap);
  });
});

it('requires full upgrades and the second payment to pass level 36', () => {
  const levels = {
    fuel: 36,
    propulsion: 36,
    controls: 36,
    income: 36,
    structure: 2,
    warhead: 36,
    radius: 36,
  };
  const profile = { ...DEFAULT_CAREER, drone: true, vehicle: 4, levels, cash: 3250 };
  expect(nextVehicle(profile)).toBe(DRONES[5]);
  expect(canBuyVehicle(profile)).toBe(true);
  expect(canBuyVehicle({ ...profile, cash: 3249 })).toBe(false);
  const last = { ...profile, vehicle: 5 };
  expect(nextVehicle(last)).toBeNull();
  for (const track of TRACKS) {
    expect(trackCap(profile, track)).toBe(levels[track]);
    expect(nextCost(profile, track)).toBeNull();
    expect(canBuyVehicle({ ...profile, levels: { ...levels, [track]: levels[track] - 1 } })).toBe(false);
    expect(nextCost(last, track)).toBe(nextCost({ ...profile, drone: false }, track));
  }
});

it.each([false, true])(
  'reserves the last missions and nuclear upgrade for the last vehicle (drone %s)',
  (drone) => {
    const vehicle = drone ? 5 : 4;
    const last = { ...DEFAULT_CAREER, drone, vehicle, levels: { ...DEFAULT_CAREER.levels, warhead: 40 } };
    const previous = { ...last, vehicle: vehicle - 1 };
    expect(targetUnlocked(previous, { id: 28 })).toBe(true);
    for (const id of [42, 43, 30]) {
      expect(targetUnlocked(previous, { id })).toBe(false);
      expect(targetUnlocked(last, { id })).toBe(true);
    }
    expect(canEquip(previous)).toBe(false);
    expect(canEquip({ ...last, levels: { ...last.levels, warhead: 39 } })).toBe(false);
    expect(canEquip(last)).toBe(true);
  },
);
